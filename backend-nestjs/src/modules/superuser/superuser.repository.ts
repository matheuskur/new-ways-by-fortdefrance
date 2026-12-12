import { Inject, Injectable } from '@nestjs/common';
import type { Prisma, SuperuserAuditAction, UserRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { nullIfNotFound } from '../../shared/database/prisma-errors.js';
import { escapeLike } from '../../shared/database/search.js';
import { runSerializable } from '../../shared/database/transactions.js';
import type { PrismaTransaction } from '../../shared/database/transactions.js';
import type { MemberRole, UpdateOrganizationInput, UserStatus } from './dto/superuser.dto.js';

export type AuditEntry = {
  actor: string;
  action: SuperuserAuditAction;
  organizationId?: string | null;
  targetUserId?: string | null;
  details?: Record<string, string | null>;
};

/** Conta não excluída logicamente. */
const activeUser = { deletedAt: null } satisfies Prisma.UserWhereInput;

export function hasOwnerRole(role: string) {
  return role.split(',').some((value) => value.trim() === 'owner');
}

/** Busca por trecho, sem diferenciar maiúsculas; curingas digitados valem como texto. */
function contains(search: string) {
  return { contains: escapeLike(search), mode: 'insensitive' } as const;
}

/** Dados de usuário que a área do superusuário pode exibir. */
const restrictedUser = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
} satisfies Prisma.UserSelect;

const organizationColumns = {
  id: true,
  name: true,
  slug: true,
  email: true,
  address: true,
  createdAt: true,
} satisfies Prisma.OrganizationSelect;

/**
 * Persistência da área do superusuário. Lê e altera dados de qualquer empresa,
 * por isso só é usada pelos services do módulo, depois do SuperuserGuard.
 *
 * As alterações que dependem de "sempre resta um proprietário" ou "sempre resta
 * um superusuário" rodam em `runSerializable`: duas operações simultâneas não
 * removem juntas os dois últimos.
 */
@Injectable()
export class SuperuserRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async insertAudit(entry: AuditEntry, tx: PrismaTransaction = this.prisma) {
    await tx.superuserAuditLog.create({
      data: {
        actor: entry.actor,
        action: entry.action,
        organizationId: entry.organizationId ?? null,
        targetUserId: entry.targetUserId ?? null,
        details: entry.details ?? {},
      },
    });
  }

  // Empresas

  async listOrganizations(search?: string) {
    const organizations = await this.prisma.organization.findMany({
      where: search ? { OR: [{ name: contains(search) }, { slug: contains(search) }] } : {},
      select: { ...organizationColumns, _count: { select: { members: true } } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return organizations.map(({ _count, ...organization }) => ({
      ...organization,
      memberCount: _count.members,
    }));
  }

  findOrganization(id: string) {
    return this.prisma.organization.findUnique({ where: { id }, select: organizationColumns });
  }

  listMembers(organizationId: string) {
    return this.prisma.member.findMany({
      where: { organizationId },
      select: { id: true, role: true, createdAt: true, user: { select: restrictedUser } },
      orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
    });
  }

  updateOrganization(
    id: string,
    data: UpdateOrganizationInput,
    actorId: string,
    audit: AuditEntry,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const organization = await nullIfNotFound(
        tx.organization.update({
          where: { id },
          data: { ...data, updatedBy: actorId },
          select: organizationColumns,
        }),
      );
      if (organization) await this.insertAudit(audit, tx);
      return organization;
    });
  }

  // Membros

  /** Altera o cargo garantindo ao menos um proprietário ativo. */
  changeMemberRole(
    organizationId: string,
    memberId: string,
    role: MemberRole,
    actorId: string,
    audit: AuditEntry,
  ) {
    return runSerializable(this.prisma, async (tx) => {
      const members = await this.membersOf(tx, organizationId);
      const target = members.find((row) => row.id === memberId);
      if (!target) return { status: 'not-found' as const };
      if (target.role === role) return { status: 'unchanged' as const, member: target };
      if (hasOwnerRole(target.role) && role !== 'owner' && !this.hasOtherOwner(members, memberId))
        return { status: 'last-owner' as const };
      await tx.member.update({
        where: { id: memberId, organizationId },
        data: { role, updatedBy: actorId },
      });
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

  /** Remove o vínculo garantindo ao menos um proprietário ativo. */
  removeMember(organizationId: string, memberId: string, audit: AuditEntry) {
    return runSerializable(this.prisma, async (tx) => {
      const members = await this.membersOf(tx, organizationId);
      const target = members.find((row) => row.id === memberId);
      if (!target) return { status: 'not-found' as const };
      if (hasOwnerRole(target.role) && !this.hasOtherOwner(members, memberId))
        return { status: 'last-owner' as const };
      await tx.member.delete({ where: { id: memberId, organizationId } });
      await this.insertAudit(
        { ...audit, targetUserId: target.userId, details: { ...audit.details, role: target.role } },
        tx,
      );
      return { status: 'ok' as const, member: target };
    });
  }

  /** Vínculos da empresa, indicando se a conta de cada um está ativa. */
  private async membersOf(tx: PrismaTransaction, organizationId: string) {
    const members = await tx.member.findMany({
      where: { organizationId },
      select: { id: true, userId: true, role: true, user: { select: { deletedAt: true } } },
    });
    return members.map(({ user, ...member }) => ({ ...member, active: user.deletedAt === null }));
  }

  /** Conta excluída não vale como proprietário: a empresa precisa de um ativo. */
  private hasOtherOwner(
    members: { id: string; role: string; active: boolean }[],
    memberId: string,
  ) {
    return members.some((row) => row.id !== memberId && row.active && hasOwnerRole(row.role));
  }

  // Usuários

  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      select: { ...restrictedUser, role: true, deletedAt: true },
    });
  }

  findUserById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { ...restrictedUser, role: true, deletedAt: true },
    });
  }

  /** Página de usuários com os vínculos de cada um e o total para a paginação. */
  async listUsers(search: string | undefined, status: UserStatus, page: number, pageSize: number) {
    const where: Prisma.UserWhereInput = {
      ...(search && { OR: [{ name: contains(search) }, { email: contains(search) }] }),
      ...(status === 'active' && activeUser),
      ...(status === 'deleted' && { deletedAt: { not: null } }),
    };
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          ...restrictedUser,
          role: true,
          createdAt: true,
          deletedAt: true,
          members: {
            select: { role: true, organization: { select: { id: true, name: true } } },
            orderBy: { organization: { name: 'asc' } },
          },
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: page * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { users, total };
  }

  /** Superusuários ativos e, de cada um, a concessão mais recente na auditoria. */
  async listSuperusers() {
    const superusers = await this.prisma.user.findMany({
      where: { role: 'superuser', ...activeUser },
      select: restrictedUser,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const grants = superusers.length
      ? await this.prisma.superuserAuditLog.findMany({
          where: {
            action: 'superuserGrant',
            targetUserId: { in: superusers.map((row) => row.id) },
          },
          select: { targetUserId: true, actor: true, createdAt: true },
          distinct: ['targetUserId'],
          orderBy: [{ targetUserId: 'asc' }, { createdAt: 'desc' }],
        })
      : [];
    return { superusers, grants };
  }

  /** Superusuários com acesso efetivo (e-mail confirmado), destinatários dos avisos. */
  listActiveSuperusers() {
    return this.prisma.user.findMany({
      where: { role: 'superuser', emailVerified: true, ...activeUser },
      select: { name: true, email: true },
    });
  }

  /** Altera o papel global, sem nunca remover o último superusuário ativo. */
  setRole(userId: string, role: UserRole, audit: AuditEntry) {
    return runSerializable(this.prisma, async (tx) => {
      const target = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (!target) return 'not-found' as const;
      if (target.role === role) return 'unchanged' as const;
      if (role !== 'superuser' && !(await this.hasOtherSuperuser(tx, userId)))
        return 'last-superuser' as const;
      await tx.user.update({ where: { id: userId }, data: { role } });
      await this.insertAudit({ ...audit, targetUserId: userId }, tx);
      return 'ok' as const;
    });
  }

  // Exclusão lógica

  /**
   * Marca a conta como excluída. Recusa quem é o único proprietário ativo de
   * alguma empresa e, para superusuário, o último ativo; nesse caso o papel é
   * revogado na mesma transação. As sessões são apagadas depois, por
   * `deleteSessions`, fora da transação.
   */
  softDeleteUser(userId: string, actorId: string, audit: Pick<AuditEntry, 'actor'>) {
    return runSerializable(this.prisma, async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, deletedAt: true },
      });
      if (!target) return { status: 'not-found' as const };
      if (target.deletedAt) return { status: 'already-deleted' as const };

      const soleOwnerOf = await this.organizationsWithoutOtherOwner(tx, userId);
      if (soleOwnerOf.length) return { status: 'sole-owner' as const, organizations: soleOwnerOf };

      const wasSuperuser = target.role === 'superuser';
      if (wasSuperuser && !(await this.hasOtherSuperuser(tx, userId)))
        return { status: 'last-superuser' as const };

      await tx.user.update({
        where: { id: userId },
        data: { deletedAt: new Date(), deletedBy: actorId, ...(wasSuperuser && { role: 'user' }) },
      });
      if (wasSuperuser)
        await this.insertAudit(
          {
            ...audit,
            action: 'superuserRevoke',
            targetUserId: userId,
            details: { reason: 'user.delete' },
          },
          tx,
        );
      await this.insertAudit({ ...audit, action: 'userDelete', targetUserId: userId }, tx);
      return { status: 'ok' as const, wasSuperuser };
    });
  }

  /** Remove a marca de exclusão. O papel não volta: a conta retorna como usuário comum. */
  restoreUser(userId: string, audit: Pick<AuditEntry, 'actor'>) {
    return runSerializable(this.prisma, async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { deletedAt: true },
      });
      if (!target) return 'not-found' as const;
      if (!target.deletedAt) return 'not-deleted' as const;
      await tx.user.update({ where: { id: userId }, data: { deletedAt: null, deletedBy: null } });
      await this.insertAudit({ ...audit, action: 'userRestore', targetUserId: userId }, tx);
      return 'ok' as const;
    });
  }

  /** Encerra todas as sessões da conta. Chamado após o commit da exclusão. */
  async deleteSessions(userId: string) {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  private async hasOtherSuperuser(tx: PrismaTransaction, userId: string) {
    const others = await tx.user.count({
      where: { role: 'superuser', id: { not: userId }, ...activeUser },
    });
    return others > 0;
  }

  /** Nomes das empresas em que a conta é proprietária e nenhum outro proprietário ativo existe. */
  private async organizationsWithoutOtherOwner(tx: PrismaTransaction, userId: string) {
    const memberships = await tx.member.findMany({
      where: { userId },
      select: {
        role: true,
        organization: {
          select: {
            name: true,
            members: {
              where: { userId: { not: userId }, user: activeUser },
              select: { role: true },
            },
          },
        },
      },
      orderBy: { organization: { name: 'asc' } },
    });
    return memberships
      .filter(
        ({ role, organization }) =>
          hasOwnerRole(role) && !organization.members.some((other) => hasOwnerRole(other.role)),
      )
      .map(({ organization }) => organization.name);
  }
}
