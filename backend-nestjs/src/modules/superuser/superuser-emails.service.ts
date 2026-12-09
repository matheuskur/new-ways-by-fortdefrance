import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../shared/config/env.js';
import { EmailService } from '../../shared/email/email.service.js';
import {
  accountDeletedEmail,
  accountRestoredEmail,
  memberAddedEmail,
  memberRemovedEmail,
  memberRoleChangedEmail,
  superuserChangedEmail,
} from './emails/superuser-email.templates.js';

type EmailUser = { name: string; email: string };

/**
 * Avisos das operações do superusuário. Os métodos nunca rejeitam: a operação
 * já foi salva, e uma falha de envio é registrada sem destinatário nem conteúdo.
 */
@Injectable()
export class SuperuserEmailsService {
  private readonly logger = new Logger('SuperuserEmails');

  constructor(
    @Inject(EmailService) private readonly email: EmailService,
    @Inject(ConfigService) private readonly config: ConfigService<Environment, true>,
  ) {}

  private url(path: string) {
    return new URL(path, this.config.get('FRONTEND_URL', { infer: true })).toString();
  }

  private async deliver(description: string, send: () => Promise<unknown>) {
    try {
      await send();
    } catch {
      this.logger.error(`Não foi possível enviar o e-mail de ${description}.`);
    }
  }

  memberAdded(user: EmailUser, organizationName: string, role: string) {
    return this.deliver('vínculo com empresa', () =>
      this.email.send({
        to: user.email,
        ...memberAddedEmail({
          name: user.name,
          organizationName,
          role,
          url: this.url('/empresas'),
        }),
      }),
    );
  }

  memberRemoved(user: EmailUser, organizationName: string) {
    return this.deliver('remoção de empresa', () =>
      this.email.send({
        to: user.email,
        ...memberRemovedEmail({ name: user.name, organizationName, url: this.url('/empresas') }),
      }),
    );
  }

  memberRoleChanged(user: EmailUser, organizationName: string, previousRole: string, role: string) {
    return this.deliver('alteração de cargo', () =>
      this.email.send({
        to: user.email,
        ...memberRoleChangedEmail({
          name: user.name,
          organizationName,
          previousRole,
          role,
          url: this.url('/empresas'),
        }),
      }),
    );
  }

  accountDeleted(user: EmailUser) {
    return this.deliver('conta desativada', () =>
      this.email.send({
        to: user.email,
        ...accountDeletedEmail({ name: user.name, url: this.url('/entrar') }),
      }),
    );
  }

  accountRestored(user: EmailUser) {
    return this.deliver('conta restaurada', () =>
      this.email.send({
        to: user.email,
        ...accountRestoredEmail({ name: user.name, url: this.url('/entrar') }),
      }),
    );
  }

  /** Um e-mail por destinatário, para não expor os endereços dos outros superusuários. */
  async superuserChanged(
    recipients: EmailUser[],
    target: EmailUser,
    granted: boolean,
    actor: string,
  ) {
    const unique = new Map(recipients.map((recipient) => [recipient.email, recipient]));
    await Promise.all(
      [...unique.values()].map((recipient) =>
        this.deliver('aviso de superusuário', () =>
          this.email.send({
            to: recipient.email,
            ...superuserChangedEmail({
              recipientName: recipient.name,
              targetName: target.name,
              targetEmail: target.email,
              granted,
              actor,
              url: this.url('/superusuario/superusuarios'),
            }),
          }),
        ),
      ),
    );
  }
}
