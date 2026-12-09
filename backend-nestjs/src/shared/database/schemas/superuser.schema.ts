import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Ações registradas na auditoria da área do superusuário. */
export const superuserAuditActions = [
  'organization.create',
  'organization.update',
  'member.add',
  'member.role',
  'member.remove',
  'superuser.grant',
  'superuser.revoke',
  'user.delete',
  'user.restore',
] as const;
export type SuperuserAuditAction = (typeof superuserAuditActions)[number];

/**
 * Histórico das operações do superusuário. Sem chaves estrangeiras: o registro
 * sobrevive à exclusão da empresa ou do usuário. `actor` é o e-mail do
 * superusuário, `cli` ou `seed`; `details` nunca guarda dados sensíveis.
 */
export const superuserAuditLog = pgTable(
  'superuser_audit_log',
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    actor: text().notNull(),
    action: text().$type<SuperuserAuditAction>().notNull(),
    organizationId: text('organization_id'),
    targetUserId: text('target_user_id'),
    details: jsonb().$type<Record<string, string | null>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('superuser_audit_log_target_idx').on(table.targetUserId, table.action, table.createdAt),
    index('superuser_audit_log_organization_idx').on(table.organizationId, table.createdAt),
  ],
);
