import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BetterAuthOptions } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { openAPI, organization } from 'better-auth/plugins';
import { organizationDetailsSchema } from '../organization/dto/organization-details.dto.js';
import { frontendOrigins, type Environment } from '../../shared/config/env.js';
import {
  EMAIL_VERIFICATION_TTL_SECONDS,
  PASSWORD_RESET_TTL_SECONDS,
} from './auth-emails.service.js';
import type { AuthEmailSender } from './auth-emails.service.js';
import { currentActor } from '../../shared/authorship/actor-context.js';

const logger = new Logger('AuthEmails');

/**
 * Envia sem aguardar: o tempo de resposta não revela se o e-mail existe.
 * Falhas são registradas sem destinatário, token, link ou detalhes do SMTP.
 */
function sendInBackground(description: string, send: () => Promise<void>) {
  void send().catch(() => logger.error(`Não foi possível enviar o e-mail de ${description}.`));
}

/**
 * Autoria gravada pelo backend: `input: false` impede enviá-la pelo corpo, mesmo em
 * chamadas de servidor, e `returned: false` a mantém fora das respostas.
 */
const authorshipField = { type: 'string', required: false, input: false, returned: false } as const;
const authorshipFields = { createdBy: authorshipField, updatedBy: authorshipField };

type AuthorshipContext = {
  path?: string;
  context: {
    returned?: unknown;
    session?: { user: { id: string } } | null;
    adapter: {
      update: (input: {
        model: string;
        where: { field: string; value: string }[];
        update: Record<string, unknown>;
      }) => Promise<unknown>;
    };
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !(value instanceof Error);
}

/**
 * Autoria das rotas cujos hooks não a alcançam: alterar cargo (o hook recebe a
 * pessoa alterada e o adaptador grava só o cargo) e aceitar convite (o hook não
 * altera o vínculo criado). Roda depois da operação bem-sucedida.
 */
async function recordMemberAuthorship(ctx: AuthorshipContext) {
  const returned = ctx.context.returned;
  if (!isRecord(returned)) return;
  const { adapter } = ctx.context;
  if (ctx.path === '/organization/update-member-role') {
    const actorId = ctx.context.session?.user.id;
    if (typeof returned.id !== 'string' || !actorId) return;
    await adapter.update({
      model: 'member',
      where: [{ field: 'id', value: returned.id }],
      update: { updatedBy: actorId },
    });
  }
  if (ctx.path === '/organization/accept-invitation') {
    const { member, invitation } = returned;
    if (!isRecord(member) || !isRecord(invitation)) return;
    if (typeof member.id !== 'string' || typeof invitation.inviterId !== 'string') return;
    // Quem convidou decidiu o vínculo e o cargo.
    await adapter.update({
      model: 'member',
      where: [{ field: 'id', value: member.id }],
      update: { createdBy: invitation.inviterId, updatedBy: invitation.inviterId },
    });
  }
}

const accountDeleted = () =>
  new APIError('FORBIDDEN', {
    code: 'ACCOUNT_DELETED',
    message: 'Esta conta foi desativada. Fale com o administrador do sistema.',
  });

/** Exclusão lógica: `deletedAt` vem do banco mesmo com `returned: false`. */
function isDeleted(user: unknown) {
  return isRecord(user) && user.deletedAt != null;
}

function validateOrganizationDetails(data: unknown) {
  const parsed = organizationDetailsSchema.partial().safeParse(data);
  if (!parsed.success) {
    throw new APIError('BAD_REQUEST', {
      code: 'INVALID_ORGANIZATION_DETAILS',
      message: 'Informe dados válidos para a empresa.',
    });
  }
  return parsed.data;
}

export function createAuthOptions(
  config: ConfigService<Environment, true>,
  emails: AuthEmailSender,
) {
  return {
    appName: 'New Ways',
    baseURL: config.get('BETTER_AUTH_URL', { infer: true }),
    basePath: '/api/auth',
    secret: config.get('BETTER_AUTH_SECRET', { infer: true }),
    trustedOrigins: frontendOrigins({
      FRONTEND_URL: config.get('FRONTEND_URL', { infer: true }),
      EXTRA_FRONTEND_ORIGINS: config.get('EXTRA_FRONTEND_ORIGINS', { infer: true }),
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: PASSWORD_RESET_TTL_SECONDS,
      revokeSessionsOnPasswordReset: true,
      // Conta excluída não recebe o link; a resposta é a mesma, sem revelar nada.
      sendResetPassword: async ({ user, token }) => {
        if (isDeleted(user)) return;
        sendInBackground('redefinição de senha', () => emails.sendPasswordReset({ user, token }));
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // O login não reenvia o link; o reenvio é pedido pelo botão (/send-verification-email).
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      expiresIn: EMAIL_VERIFICATION_TTL_SECONDS,
      sendVerificationEmail: async ({ user, url }) => {
        if (isDeleted(user)) return;
        sendInBackground('verificação de conta', () => emails.sendEmailVerification({ user, url }));
      },
    },
    advanced: { disableOriginCheck: false, disableCSRFCheck: false },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // O reenvio nativo usa um callback que ignora falhas de e-mail; convide novamente.
        if (ctx.path === '/organization/invite-member' && ctx.body?.resend) {
          throw new APIError('BAD_REQUEST', {
            code: 'INVITATION_RESEND_UNSUPPORTED',
            message: 'Para reenviar o convite, convide o mesmo e-mail novamente.',
          });
        }
        // Conta excluída não é convidada: o caminho é restaurá-la.
        if (ctx.path === '/organization/invite-member' && typeof ctx.body?.email === 'string') {
          const found = await ctx.context.internalAdapter.findUserByEmail(ctx.body.email);
          if (isDeleted(found?.user)) {
            throw new APIError('BAD_REQUEST', {
              code: 'USER_DELETED',
              message: 'Esta conta foi excluída e não pode ser convidada.',
            });
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        await recordMemberAuthorship(ctx as unknown as AuthorshipContext);
      }),
    },
    databaseHooks: {
      session: {
        create: {
          // Cobre login, login automático após confirmar o e-mail e qualquer outro
          // caminho que crie sessão. Só roda depois da senha correta.
          before: async (session, ctx) => {
            const found = await ctx?.context.internalAdapter.findUserById(session.userId);
            if (isDeleted(found)) throw accountDeleted();
          },
        },
      },
    },
    user: {
      additionalFields: {
        // Papel global no sistema. `input: false` impede defini-lo pelo cadastro ou pelo
        // /update-user: só o SuperuserRoleService (tela, linha de comando e seed) o altera.
        role: {
          type: 'string',
          required: false,
          defaultValue: 'user',
          input: false,
        },
        // Exclusão lógica, gravada só pela área do superusuário.
        deletedAt: { type: 'date', required: false, input: false, returned: false },
        deletedBy: { type: 'string', required: false, input: false, returned: false },
      },
    },
    session: {
      expiresIn: 2 * 60 * 60,
      updateAge: 0,
      cookieCache: { enabled: false },
    },
    plugins: [
      organization({
        // Empresas são criadas somente pela área do superusuário (ação de sistema).
        allowUserToCreateOrganization: false,
        requireEmailVerificationOnInvitation: true,
        // Convidar novamente cancela o convite pendente e envia um novo e-mail.
        cancelPendingInvitationsOnReInvite: true,
        schema: {
          organization: {
            additionalFields: {
              address: {
                type: 'string',
                required: false,
                validator: { input: organizationDetailsSchema.shape.address },
              },
              email: {
                type: 'string',
                required: false,
                validator: { input: organizationDetailsSchema.shape.email },
              },
              ...authorshipFields,
              updatedAt: {
                type: 'date',
                required: false,
                input: false,
                returned: false,
                defaultValue: () => new Date(),
              },
            },
          },
          member: { additionalFields: authorshipFields },
        },
        organizationHooks: {
          // A alteração já foi salva: o e-mail não deve fazê-la parecer ter falhado.
          afterUpdateMemberRole: async ({ member, previousRole, user, organization: company }) => {
            if (member.role === previousRole) return;
            sendInBackground('alteração de cargo', () =>
              emails.sendMemberRoleChanged({
                user,
                organizationName: company.name,
                previousRole,
                role: member.role,
              }),
            );
          },
          // O envio fica neste hook, e não em sendInvitationEmail, porque o Better Auth
          // descarta falhas daquele callback; aqui o erro chega a quem convidou.
          afterCreateInvitation: async ({ invitation, inviter, organization: company }) => {
            try {
              await emails.sendInvitation({
                id: invitation.id,
                email: invitation.email,
                role: invitation.role,
                expiresAt: invitation.expiresAt,
                organizationName: company.name,
                inviter,
              });
            } catch {
              logger.error('Não foi possível enviar o e-mail de convite.');
              throw new APIError('BAD_GATEWAY', {
                code: 'INVITATION_EMAIL_FAILED',
                message: 'Não foi possível enviar o e-mail de convite. Tente novamente.',
              });
            }
          },
          // Na criação pela área do superusuário (ação de sistema), `user` é o
          // proprietário; o autor real vem do contexto (runAsActor).
          beforeCreateOrganization: async ({ organization: data, user }) => {
            const actorId = currentActor() ?? user.id;
            return {
              data: {
                ...data,
                ...validateOrganizationDetails(data),
                createdBy: actorId,
                updatedBy: actorId,
              },
            };
          },
          // `user` é quem entra na empresa, não quem o adiciona: sem contexto, a
          // autoria fica nula em vez de registrar a pessoa errada.
          beforeAddMember: async ({ member: data }) => {
            const actorId = currentActor() ?? null;
            return { data: { ...data, createdBy: actorId, updatedBy: actorId } };
          },
          beforeUpdateOrganization: async ({ organization: data, user }) => {
            if (data.slug !== undefined) {
              throw new APIError('BAD_REQUEST', {
                code: 'ORGANIZATION_CODE_IMMUTABLE',
                message: 'O código da empresa não pode ser alterado.',
              });
            }
            return {
              data: {
                ...data,
                ...validateOrganizationDetails(data),
                updatedBy: currentActor() ?? user.id,
                updatedAt: new Date(),
              },
            };
          },
        },
      }),
      openAPI(),
    ],
  } satisfies BetterAuthOptions;
}
