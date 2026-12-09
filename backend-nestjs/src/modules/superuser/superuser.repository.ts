import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../../shared/database/database.service.js';
import { session, user, type UserRole } from '../../shared/database/schemas/auth.schema.js';
import { member, organization } from '../../shared/database/schemas/organization.schema.js';
import {
  superuserAuditLog,
  type SuperuserAuditAction,
} from '../../shared/database/schemas/superuser.schema.js';
import type { MemberRole, UpdateOrganizationInput, UserStatus } from './dto/superuser.dto.js';

export type AuditEntry = {
  actor: string;
  action: SuperuserAuditAction;
  organizationId?: string | null;
  targetUserId?: string | null;
  details?: Record<string, string | null>;
};

type Transaction = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

/** Serializa alterações de papel e exclusões de conta (regra do último superusuário). */
const roleLock = sql`select pg_advisory_xact_lock(hashtext('superuser-role'))`;

const activeUser = isNull(user.deletedAt);

export function hasOwnerRole(role: string) {
  return role.split(',').some((value) => value.trim() === 'owner');
}

/** Escapa curingas do ILIKE: a busca é sempre por trecho literal. */
function contains(value: string) {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const restrictedUser = {
  id: user.id,
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified,
};

const organizationColumns = {
  id: organization.id,
  name: organization.name,
  slug: organization.slug,
  email: organization.email,
  address: organization.address,
  createdAt: organization.createdAt,
};

/**
 * Persistência da área do superusuário. Lê e altera dados de qualquer empresa,
 * por isso só é usada pelos services do módulo, depois do SuperuserGuard.
 */
@Injectable()
export class SuperuserRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  async insertAudit(entry: AuditEntry, tx: Transaction | DatabaseService['db'] = this.db) {
    await tx.insert(superuserAuditLog).values({
      actor: entry.actor,
      action: entry.action,
      organizationId: entry.organizationId ?? null,
      targetUserId: entry.targetUserId ?? null,
      details: entry.details ?? {},
    });
  }

  // Empresas

  listOrganizations(search?: string) {
    const filter = search
      ? or(ilike(organization.name, contains(search)), ilike(organization.slug, contains(search)))
      : undefined;
    return this.db
      .select({ ...organizationColumns, memberCount: count(member.id) })
      .from(organization)
      .leftJoin(member, eq(member.organizationId, organization.id))
      .where(filter)
      .groupBy(organization.id)
      .orderBy(asc(organization.name), asc(organization.id));
  }

  async findOrganization(id: string) {
    const [row] = await this.db
      .select(organizationColumns)
      .from(organization)
      .where(eq(organization.id, id))
      .limit(1);
    return row;
  }

  listMembers(organizationId: string) {
    return this.db
      .select({
        id: member.id,
        role: member.role,
        createdAt: member.createdAt,
        user: restrictedUser,
      })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(eq(member.organizationId, organizationId))
      .orderBy(asc(user.name), asc(member.id));
  }

  updateOrganization(
    id: string,
    data: UpdateOrganizationInput,
    actorId: string,
    audit: AuditEntry,
  ) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(organization)
        .set({ ...data, updatedBy: actorId })
        .where(eq(organization.id, id))
        .returning(organizationColumns);
      if (row) await this.insertAudit(audit, tx);
      return row;
    });
  }

  // Membros

  /**
   * Altera o cargo garantindo ao menos um proprietário. Os vínculos da empresa
   * ficam bloqueados na transação, então duas alterações simultâneas não
   * removem juntas os dois últimos proprietários.
   */
  changeMemberRole(
    organizationId: string,
    memberId: string,
    role: MemberRole,
    actorId: string,
    audit: AuditEntry,
  ) {
    return this.db.transaction(async (tx) => {
      const members = await this.lockMembers(tx, organizationId);
      const target = members.find((row) => row.id === memberId);
      if (!target) return { status: 'not-found' as const };
      if (target.role === role) return { status: 'unchanged' as const, member: target };
      if (hasOwnerRole(target.role) && role !== 'owner' && !this.hasOtherOwner(members, memberId))
        return { status: 'last-owner' as const };
      await tx
        .update(member)
        .set({ role, updatedBy: actorId })
        .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)));
      await this.insertAudit(
        {
          ...audit,
          targetUserId: target.userId,
          details: { ...audit.details, previousRole: target.role, role },
        },
        tx,
      );
      return { status: 'ok' as const, member: target, previousRole: target.role };
    });
  }

  removeMember(organizationId: string, memberId: string, audit: AuditEntry) {
    return this.db.transaction(async (tx) => {
      const members = await this.lockMembers(tx, organizationId);
      const target = members.find((row) => row.id === memberId);
      if (!target) return { status: 'not-found' as const };
      if (hasOwnerRole(target.role) && !this.hasOtherOwner(members, memberId))
        return { status: 'last-owner' as const };
      await tx
        .delete(member)
        .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)));
      await this.insertAudit(
        { ...audit, targetUserId: target.userId, details: { ...audit.details, role: target.role } },
        tx,
      );
      return { status: 'ok' as const, member: target };
    });
  }

  private lockMembers(tx: Transaction, organizationId: string) {
    return tx
      .select({
        id: member.id,
        userId: member.userId,
        role: member.role,
        active: sql<boolean>`${user.deletedAt} is null`,
      })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(eq(member.organizationId, organizationId))
      .for('update', { of: member });
  }

  /** Conta excluída não vale como proprietário: a empresa precisa de um ativo. */
  private hasOtherOwner(
    members: { id: string; role: string; active: boolean }[],
    memberId: string,
  ) {
    return members.some((row) => row.id !== memberId && row.active && hasOwnerRole(row.role));
  }

  // Usuários

  async findUserByEmail(email: string) {
    const [row] = await this.db
      .select({ ...restrictedUser, role: user.role, deletedAt: user.deletedAt })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    return row;
  }

  async findUserById(id: string) {
    const [row] = await this.db
      .select({ ...restrictedUser, role: user.role, deletedAt: user.deletedAt })
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    return row;
  }

  async listUsers(
    search: string | undefined,
    status: UserStatus,
    page: number,
    pageSize: number,
  ) {
    const filter = and(
      search
        ? or(ilike(user.name, contains(search)), ilike(user.email, contains(search)))
        : undefined,
      status === 'active' ? activeUser : status === 'deleted' ? isNotNull(user.deletedAt) : undefined,
    );
    const [users, [totals]] = await Promise.all([
      this.db
        .select({
          ...restrictedUser,
          role: user.role,
          createdAt: user.createdAt,
          deletedAt: user.deletedAt,
        })
        .from(user)
        .where(filter)
        .orderBy(asc(user.name), asc(user.id))
        .limit(pageSize)
        .offset(page * pageSize),
      this.db.select({ total: count() }).from(user).where(filter),
    ]);
    const memberships = users.length
      ? await this.db
          .select({
            userId: member.userId,
            organizationId: organization.id,
            organizationName: organization.name,
            role: member.role,
          })
          .from(member)
          .innerJoin(organization, eq(member.organizationId, organization.id))
          .where(
            inArray(
              member.userId,
              users.map((row) => row.id),
            ),
          )
          .orderBy(asc(organization.name))
      : [];
    return { users, memberships, total: totals?.total ?? 0 };
  }

  async listSuperusers() {
    const superusers = await this.db
      .select(restrictedUser)
      .from(user)
      .where(and(eq(user.role, 'superuser'), activeUser))
      .orderBy(asc(user.name), asc(user.id));
    const grants = superusers.length
      ? await this.db
          .selectDistinctOn([superuserAuditLog.targetUserId], {
            targetUserId: superuserAuditLog.targetUserId,
            actor: superuserAuditLog.actor,
            createdAt: superuserAuditLog.createdAt,
          })
          .from(superuserAuditLog)
          .where(
            and(
              eq(superuserAuditLog.action, 'superuser.grant'),
              inArray(
                superuserAuditLog.targetUserId,
                superusers.map((row) => row.id),
              ),
            ),
          )
          .orderBy(superuserAuditLog.targetUserId, desc(superuserAuditLog.createdAt))
      : [];
    return { superusers, grants };
  }

  /** Superusuários com acesso efetivo (e-mail confirmado), destinatários dos avisos. */
  listActiveSuperusers() {
    return this.db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(and(eq(user.role, 'superuser'), eq(user.emailVerified, true), activeUser));
  }

  /**
   * Altera o papel global. Um bloqueio consultivo serializa as alterações, então
   * duas revogações simultâneas não removem juntas os dois últimos superusuários.
   */
  setRole(userId: string, role: UserRole, audit: AuditEntry) {
    return this.db.transaction(async (tx) => {
      await tx.execute(roleLock);
      const [target] = await tx
        .select({ role: user.role })
        .from(user)
        .where(eq(user.id, userId))
        .for('update');
      if (!target) return 'not-found' as const;
      if (target.role === role) return 'unchanged' as const;
      if (role !== 'superuser') {
        const [others] = await tx
          .select({ total: count() })
          .from(user)
          .where(and(eq(user.role, 'superuser'), ne(user.id, userId), activeUser));
        if (!others?.total) return 'last-superuser' as const;
      }
      await tx.update(user).set({ role }).where(eq(user.id, userId));
      await this.insertAudit({ ...audit, targetUserId: userId }, tx);
      return 'ok' as const;
    });
  }

  // Exclusão lógica

  /**
   * Marca a conta como excluída. Recusa quem é o único proprietário ativo de
   * alguma empresa e, para superusuário, o último ativo; nesse caso o papel é
   * revogado na mesma transação. O lock consultivo serializa exclusões e
   * alterações de papel, e os vínculos das empresas ficam bloqueados.
   * As sessões são apagadas depois, por `deleteSessions`, fora da transação.
   */
  softDeleteUser(userId: string, actorId: string, audit: Pick<AuditEntry, 'actor'>) {
    return this.db.transaction(async (tx) => {
      await tx.execute(roleLock);
      const [target] = await tx
        .select({ role: user.role, deletedAt: user.deletedAt })
        .from(user)
        .where(eq(user.id, userId))
        .for('update');
      if (!target) return { status: 'not-found' as const };
      if (target.deletedAt) return { status: 'already-deleted' as const };

      const soleOwnerOf = await this.organizationsWithoutOtherOwner(tx, userId);
      if (soleOwnerOf.length) return { status: 'sole-owner' as const, organizations: soleOwnerOf };

      const wasSuperuser = target.role === 'superuser';
      if (wasSuperuser) {
        const [others] = await tx
          .select({ total: count() })
          .from(user)
          .where(and(eq(user.role, 'superuser'), ne(user.id, userId), activeUser));
        if (!others?.total) return { status: 'last-superuser' as const };
      }

      await tx
        .update(user)
        .set({ deletedAt: new Date(), deletedBy: actorId, ...(wasSuperuser && { role: 'user' }) })
        .where(eq(user.id, userId));
      if (wasSuperuser)
        await this.insertAudit(
          { ...audit, action: 'superuser.revoke', targetUserId: userId, details: { reason: 'user.delete' } },
          tx,
        );
      await this.insertAudit({ ...audit, action: 'user.delete', targetUserId: userId }, tx);
      return { status: 'ok' as const, wasSuperuser };
    });
  }

  /** Remove a marca de exclusão. O papel não volta: a conta retorna como usuário comum. */
  restoreUser(userId: string, audit: Pick<AuditEntry, 'actor'>) {
    return this.db.transaction(async (tx) => {
      const [target] = await tx
        .select({ deletedAt: user.deletedAt })
        .from(user)
        .where(eq(user.id, userId))
        .for('update');
      if (!target) return 'not-found' as const;
      if (!target.deletedAt) return 'not-deleted' as const;
      await tx.update(user).set({ deletedAt: null, deletedBy: null }).where(eq(user.id, userId));
      await this.insertAudit({ ...audit, action: 'user.restore', targetUserId: userId }, tx);
      return 'ok' as const;
    });
  }

  /** Encerra todas as sessões da conta. Chamado após o commit da exclusão. */
  async deleteSessions(userId: string) {
    await this.db.delete(session).where(eq(session.userId, userId));
  }

  /** Empresas em que a conta é proprietária e nenhum outro proprietário ativo existe. */
  private async organizationsWithoutOtherOwner(tx: Transaction, userId: string) {
    const owned = (
      await tx
        .select({ organizationId: member.organizationId, role: member.role })
        .from(member)
        .where(eq(member.userId, userId))
    ).filter((row) => hasOwnerRole(row.role));
    if (!owned.length) return [];
    const ids = owned.map((row) => row.organizationId);
    // Bloqueia os vínculos, como nas alterações de cargo, antes de contar os proprietários.
    const others = await tx
      .select({ organizationId: member.organizationId, userId: member.userId, role: member.role })
      .from(member)
      .where(and(inArray(member.organizationId, ids), ne(member.userId, userId)))
      .for('update');
    const otherOwnerIds = [
      ...new Set(others.filter((row) => hasOwnerRole(row.role)).map((row) => row.userId)),
    ];
    const activeOwners = otherOwnerIds.length
      ? new Set(
          (
            await tx
              .select({ id: user.id })
              .from(user)
              .where(and(inArray(user.id, otherOwnerIds), activeUser))
          ).map((row) => row.id),
        )
      : new Set<string>();
    const covered = new Set(
      others
        .filter((row) => hasOwnerRole(row.role) && activeOwners.has(row.userId))
        .map((row) => row.organizationId),
    );
    const missing = ids.filter((id) => !covered.has(id));
    if (!missing.length) return [];
    const names = await tx
      .select({ name: organization.name })
      .from(organization)
      .where(inArray(organization.id, missing))
      .orderBy(asc(organization.name));
    return names.map((row) => row.name);
  }
}
