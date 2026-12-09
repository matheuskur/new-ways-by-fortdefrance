import { Inject, Injectable } from '@nestjs/common';
import { SuperuserEmailsService } from './superuser-emails.service.js';
import { superuserErrors } from './superuser-errors.js';
import { SuperuserRepository } from './superuser.repository.js';
import { superuserListResponseSchema } from './dto/superuser.dto.js';

/** Quem pede a alteração: e-mail e ID do superusuário logado, ou `cli` e `seed`. */
export type RoleActor =
  { kind: 'superuser'; userId: string; email: string } | { kind: 'cli' } | { kind: 'seed' };

export type RoleChangeResult = 'granted' | 'revoked' | 'unchanged';

function actorName(actor: RoleActor) {
  return actor.kind === 'superuser' ? actor.email : actor.kind;
}

/**
 * Regra única de concessão e revogação de superusuário, usada pela tela, pela
 * linha de comando e pelo seed. Toda alteração efetiva gera auditoria e avisa
 * todos os superusuários.
 */
@Injectable()
export class SuperuserRolesService {
  constructor(
    @Inject(SuperuserRepository) private readonly repository: SuperuserRepository,
    @Inject(SuperuserEmailsService) private readonly emails: SuperuserEmailsService,
  ) {}

  async list() {
    const { superusers, grants } = await this.repository.listSuperusers();
    const lastGrant = new Map(grants.map((grant) => [grant.targetUserId, grant]));
    return superuserListResponseSchema.parse(
      superusers.map((row) => {
        const grant = lastGrant.get(row.id);
        return {
          ...row,
          grantedAt: grant?.createdAt.toISOString() ?? null,
          grantedBy: grant?.actor ?? null,
        };
      }),
    );
  }

  /**
   * Concede o papel a uma conta existente e confirmada. O seed é a exceção: grava o
   * papel do usuário inicial antes da confirmação, e o acesso só vale depois dela.
   */
  async grant(email: string, actor: RoleActor): Promise<RoleChangeResult> {
    const target = await this.repository.findUserByEmail(email.trim().toLowerCase());
    if (!target) throw superuserErrors.userNotFound();
    if (target.deletedAt) throw superuserErrors.userDeleted();
    if (!target.emailVerified && actor.kind !== 'seed') throw superuserErrors.userNotVerified();
    const result = await this.repository.setRole(target.id, 'superuser', {
      actor: actorName(actor),
      action: 'superuser.grant',
    });
    if (result === 'not-found') throw superuserErrors.userNotFound();
    if (result === 'unchanged') return 'unchanged';
    await this.notify(target, true, actor);
    return 'granted';
  }

  async revokeById(userId: string, actor: RoleActor) {
    const target = await this.repository.findUserById(userId);
    if (!target) throw superuserErrors.userNotFound();
    return this.revoke(target, actor);
  }

  async revokeByEmail(email: string, actor: RoleActor) {
    const target = await this.repository.findUserByEmail(email.trim().toLowerCase());
    if (!target) throw superuserErrors.userNotFound();
    return this.revoke(target, actor);
  }

  private async revoke(
    target: { id: string; name: string; email: string },
    actor: RoleActor,
  ): Promise<RoleChangeResult> {
    if (actor.kind === 'superuser' && actor.userId === target.id) {
      throw superuserErrors.selfRevoke();
    }
    // Os destinatários são lidos antes, para o rebaixado também receber o aviso.
    const recipients = await this.repository.listActiveSuperusers();
    const result = await this.repository.setRole(target.id, 'user', {
      actor: actorName(actor),
      action: 'superuser.revoke',
    });
    if (result === 'not-found') throw superuserErrors.userNotFound();
    if (result === 'last-superuser') throw superuserErrors.lastSuperuser();
    if (result === 'unchanged') return 'unchanged';
    await this.deliver(
      actor,
      this.emails.superuserChanged(recipients, target, false, actorName(actor)),
    );
    return 'revoked';
  }

  private async notify(
    target: { name: string; email: string },
    granted: boolean,
    actor: RoleActor,
  ) {
    const recipients = await this.repository.listActiveSuperusers();
    await this.deliver(
      actor,
      this.emails.superuserChanged(recipients, target, granted, actorName(actor)),
    );
  }

  /**
   * Pela tela, o envio segue em segundo plano. Na linha de comando e no seed, é
   * aguardado para o processo não encerrar antes. O envio nunca rejeita.
   */
  private async deliver(actor: RoleActor, sending: Promise<void>) {
    if (actor.kind === 'superuser') return;
    await sending;
  }
}
