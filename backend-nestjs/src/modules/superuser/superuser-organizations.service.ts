import { Inject, Injectable } from '@nestjs/common';
import { APIError } from 'better-auth/api';
import type { AuthSession } from '../auth/auth.factory.js';
import { AuthService } from '../auth/auth.service.js';
import { runAsActor } from '../../shared/authorship/actor-context.js';
import { SuperuserEmailsService } from './superuser-emails.service.js';
import { superuserErrors } from './superuser-errors.js';
import { SuperuserRepository, type AuditEntry } from './superuser.repository.js';
import {
  organizationDetailSchema,
  organizationListResponseSchema,
  type AddMemberInput,
  type CreateOrganizationInput,
  type MemberRole,
  type UpdateOrganizationInput,
} from './dto/superuser.dto.js';

function betterAuthCode(error: unknown) {
  if (!(error instanceof APIError)) return undefined;
  const body: unknown = error.body;
  return body && typeof body === 'object' && 'code' in body ? body.code : undefined;
}

/**
 * Empresas e membros de qualquer empresa, sem que o superusuário seja membro.
 * Criar empresa e adicionar membro usam as ações de sistema do Better Auth
 * (chamadas sem sessão). Editar, alterar cargo e remover não existem para quem
 * não é membro, então são próprios e reproduzem as regras do plugin.
 */
@Injectable()
export class SuperuserOrganizationsService {
  constructor(
    @Inject(SuperuserRepository) private readonly repository: SuperuserRepository,
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(SuperuserEmailsService) private readonly emails: SuperuserEmailsService,
  ) {}

  async list(search?: string) {
    const rows = await this.repository.listOrganizations(search);
    return organizationListResponseSchema.parse(
      rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    );
  }

  async detail(id: string) {
    const company = await this.repository.findOrganization(id);
    if (!company) throw superuserErrors.organizationNotFound();
    const members = await this.repository.listMembers(id);
    return organizationDetailSchema.parse({
      ...company,
      createdAt: company.createdAt.toISOString(),
      members: members.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    });
  }

  async create(data: CreateOrganizationInput, session: AuthSession) {
    const owner = await this.requireVerifiedUser(data.ownerEmail);
    let created: { id: string };
    try {
      // Sem headers: ação de sistema, que ignora allowUserToCreateOrganization e
      // torna o dono informado proprietário. O hook valida endereço e e-mail.
      // runAsActor: os hooks gravam o superusuário como autor, não o proprietário.
      created = await runAsActor(session.user.id, () =>
        this.authService.auth.api.createOrganization({
          body: {
            name: data.name,
            slug: data.slug,
            address: data.address ?? undefined,
            email: data.email ?? undefined,
            userId: owner.id,
          },
        }),
      );
    } catch (error) {
      if (betterAuthCode(error) === 'ORGANIZATION_ALREADY_EXISTS')
        throw superuserErrors.organizationSlugTaken();
      throw error;
    }
    await this.repository.insertAudit(
      this.audit(session, 'organization.create', created.id, {
        name: data.name,
        slug: data.slug,
        ownerEmail: owner.email,
      }),
    );
    void this.emails.memberAdded(owner, data.name, 'owner');
    return this.detail(created.id);
  }

  async update(id: string, data: UpdateOrganizationInput, session: AuthSession) {
    const changed = Object.fromEntries(
      Object.entries(data).map(([key, value]) => [key, value ?? null]),
    );
    const row = await this.repository.updateOrganization(
      id,
      data,
      session.user.id,
      this.audit(session, 'organization.update', id, changed),
    );
    if (!row) throw superuserErrors.organizationNotFound();
    return this.detail(id);
  }

  async addMember(id: string, data: AddMemberInput, session: AuthSession) {
    const company = await this.repository.findOrganization(id);
    if (!company) throw superuserErrors.organizationNotFound();
    const target = await this.requireVerifiedUser(data.email);
    try {
      // Ação só de servidor: não confere permissões nem e-mail confirmado, por isso
      // a conta foi validada acima.
      await runAsActor(session.user.id, () =>
        this.authService.auth.api.addMember({
          body: { userId: target.id, organizationId: id, role: data.role },
        }),
      );
    } catch (error) {
      const code = betterAuthCode(error);
      if (code === 'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION')
        throw superuserErrors.alreadyMember();
      if (code === 'ORGANIZATION_MEMBERSHIP_LIMIT_REACHED') throw superuserErrors.membershipLimit();
      throw error;
    }
    await this.repository.insertAudit({
      ...this.audit(session, 'member.add', id, { role: data.role }),
      targetUserId: target.id,
    });
    void this.emails.memberAdded(target, company.name, data.role);
    return this.detail(id);
  }

  async changeMemberRole(id: string, memberId: string, role: MemberRole, session: AuthSession) {
    const company = await this.repository.findOrganization(id);
    if (!company) throw superuserErrors.organizationNotFound();
    const result = await this.repository.changeMemberRole(
      id,
      memberId,
      role,
      session.user.id,
      this.audit(session, 'member.role', id),
    );
    if (result.status === 'not-found') throw superuserErrors.memberNotFound();
    if (result.status === 'last-owner') throw superuserErrors.lastOwner();
    if (result.status === 'ok') {
      const target = await this.repository.findUserById(result.member.userId);
      if (target)
        void this.emails.memberRoleChanged(target, company.name, result.previousRole, role);
    }
    return this.detail(id);
  }

  async removeMember(id: string, memberId: string, session: AuthSession) {
    const company = await this.repository.findOrganization(id);
    if (!company) throw superuserErrors.organizationNotFound();
    const result = await this.repository.removeMember(
      id,
      memberId,
      this.audit(session, 'member.remove', id),
    );
    if (result.status === 'not-found') throw superuserErrors.memberNotFound();
    if (result.status === 'last-owner') throw superuserErrors.lastOwner();
    const target = await this.repository.findUserById(result.member.userId);
    if (target) void this.emails.memberRemoved(target, company.name);
  }

  private async requireVerifiedUser(email: string) {
    const target = await this.repository.findUserByEmail(email);
    if (!target) throw superuserErrors.userNotFound();
    if (target.deletedAt) throw superuserErrors.userDeleted();
    if (!target.emailVerified) throw superuserErrors.userNotVerified();
    return target;
  }

  private audit(
    session: AuthSession,
    action: AuditEntry['action'],
    organizationId: string,
    details?: AuditEntry['details'],
  ): AuditEntry {
    return { actor: session.user.email, action, organizationId, details };
  }
}
