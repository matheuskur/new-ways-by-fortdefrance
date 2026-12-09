import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../../shared/database/database.service.js';
import { user, type UserRole } from '../../shared/database/schemas/auth.schema.js';
import { member, organization } from '../../shared/database/schemas/organization.schema.js';
import {
  superuserAuditLog,
  type SuperuserAuditAction,
} from '../../shared/database/schemas/superuser.schema.js';
import type { MemberRole, UpdateOrganizationInput } from './dto/superuser.dto.js';

export type AuditEntry = {
  actor: string;
  action: SuperuserAuditAction;
  organizationId?: string | null;
  targetUserId?: string | null;
  details?: Record<string, string | null>;
};

type Transaction = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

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
      .select({ id: member.id, userId: member.userId, role: member.role })
      .from(member)
      .where(eq(member.organizationId, organizationId))
      .for('update');
  }

  private hasOtherOwner(members: { id: string; role: string }[], memberId: string) {
    return members.some((row) => row.id !== memberId && hasOwnerRole(row.role));
  }

  // Usuários

  async findUserByEmail(email: string) {
    const [row] = await this.db
      .select({ ...restrictedUser, role: user.role })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    return row;
  }

  async findUserById(id: string) {
    const [row] = await this.db
      .select({ ...restrictedUser, role: user.role })
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    return row;
  }

  async listUsers(search: string | undefined, page: number, pageSize: number) {
    const filter = search
      ? or(ilike(user.name, contains(search)), ilike(user.email, contains(search)))
      : undefined;
    const [users, [totals]] = await Promise.all([
      this.db
        .select({ ...restrictedUser, role: user.role, createdAt: user.createdAt })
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
      .where(eq(user.role, 'superuser'))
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
      .where(and(eq(user.role, 'superuser'), eq(user.emailVerified, true)));
  }

  /**
   * Altera o papel global. Um bloqueio consultivo serializa as alterações, então
   * duas revogações simultâneas não removem juntas os dois últimos superusuários.
   */
  setRole(userId: string, role: UserRole, audit: AuditEntry) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('superuser-role'))`);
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
          .where(and(eq(user.role, 'superuser'), ne(user.id, userId)));
        if (!others?.total) return 'last-superuser' as const;
      }
      await tx.update(user).set({ role }).where(eq(user.id, userId));
      await this.insertAudit({ ...audit, targetUserId: userId }, tx);
      return 'ok' as const;
    });
  }
}
