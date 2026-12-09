import { Inject, Injectable } from '@nestjs/common';
import type { AuthSession } from '../auth/auth.factory.js';
import { SuperuserEmailsService } from './superuser-emails.service.js';
import { superuserErrors } from './superuser-errors.js';
import { SuperuserRepository } from './superuser.repository.js';
import {
  USERS_PAGE_SIZE,
  userListResponseSchema,
  type UserListQuery,
} from './dto/superuser.dto.js';

/**
 * Contas do sistema e a exclusão lógica. Excluir encerra as sessões e mantém
 * dados e vínculos para a restauração; a conta de superusuário perde o papel.
 */
@Injectable()
export class SuperuserUsersService {
  constructor(
    @Inject(SuperuserRepository) private readonly repository: SuperuserRepository,
    @Inject(SuperuserEmailsService) private readonly emails: SuperuserEmailsService,
  ) {}

  async list({ search, status, page }: UserListQuery) {
    const { users, memberships, total } = await this.repository.listUsers(
      search,
      status,
      page,
      USERS_PAGE_SIZE,
    );
    return userListResponseSchema.parse({
      users: users.map(({ role, createdAt, deletedAt, ...row }) => ({
        ...row,
        deletedAt: deletedAt?.toISOString() ?? null,
        // Indica o papel gravado; o selo mostra "pendente" quando falta confirmar o e-mail.
        isSuperuser: role === 'superuser',
        createdAt: createdAt.toISOString(),
        memberships: memberships
          .filter((membership) => membership.userId === row.id)
          .map(({ organizationId, organizationName, role: memberRole }) => ({
            organizationId,
            organizationName,
            role: memberRole,
          })),
      })),
      total,
      page,
      pageSize: USERS_PAGE_SIZE,
    });
  }

  async softDelete(userId: string, session: AuthSession) {
    if (userId === session.user.id) throw superuserErrors.selfDelete();
    const target = await this.repository.findUserById(userId);
    if (!target) throw superuserErrors.userNotFound();
    // Lidos antes, para o superusuário excluído também receber o aviso de revogação.
    const recipients =
      target.role === 'superuser' ? await this.repository.listActiveSuperusers() : [];
    const result = await this.repository.softDeleteUser(userId, session.user.id, {
      actor: session.user.email,
    });
    if (result.status === 'not-found') throw superuserErrors.userNotFound();
    if (result.status === 'already-deleted') throw superuserErrors.userAlreadyDeleted();
    if (result.status === 'sole-owner') throw superuserErrors.soleOwner(result.organizations);
    if (result.status === 'last-superuser') throw superuserErrors.lastSuperuser();
    // Depois do commit: uma sessão criada durante a transação também é removida, e
    // novas sessões são recusadas pelo hook do Better Auth.
    await this.repository.deleteSessions(userId);
    void this.emails.accountDeleted(target);
    if (result.wasSuperuser)
      void this.emails.superuserChanged(recipients, target, false, session.user.email);
  }

  async restore(userId: string, session: AuthSession) {
    const target = await this.repository.findUserById(userId);
    if (!target) throw superuserErrors.userNotFound();
    const result = await this.repository.restoreUser(userId, { actor: session.user.email });
    if (result === 'not-found') throw superuserErrors.userNotFound();
    if (result === 'not-deleted') throw superuserErrors.userNotDeleted();
    void this.emails.accountRestored(target);
  }
}
