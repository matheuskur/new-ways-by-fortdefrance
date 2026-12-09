import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../../../src/shared/database/database.service.js';
import * as schema from '../../../src/shared/database/schemas/index.js';
import { SuperuserRepository } from '../../../src/modules/superuser/superuser.repository.js';

describe('SuperuserRepository', () => {
  const query =
    vi.fn<
      (statement: { text: string } | string, values?: unknown[]) => Promise<{ rows: unknown[] }>
    >();
  const textOf = (statement: { text: string } | string | undefined) =>
    typeof statement === 'string' ? statement : (statement?.text ?? '');
  const db = drizzle({ client: { query } as unknown as Pool, schema });
  const repository = new SuperuserRepository({ db } as DatabaseService);
  const statements = () => query.mock.calls.map(([statement]) => textOf(statement));
  const respond = (handlers: [match: string, rows: unknown[]][]) =>
    query.mockImplementation(async (statement) => {
      const handler = handlers.find(([match]) => textOf(statement).includes(match));
      return { rows: handler?.[1] ?? [] };
    });
  const audit = {
    actor: 'root@example.com',
    action: 'member.role' as const,
    organizationId: 'org',
  };

  beforeEach(() => query.mockReset());

  describe('edição de empresa', () => {
    it('grava o superusuário como autor da alteração e audita na mesma transação', async () => {
      respond([['update "organization"', [['org', 'Nova', 'nova', null, null, new Date()]]]]);
      await repository.updateOrganization('org', { name: 'Nova' }, 'su-1', {
        ...audit,
        action: 'organization.update',
      });
      const update = query.mock.calls.find(([statement]) =>
        textOf(statement).startsWith('update "organization"'),
      );
      expect(textOf(update?.[0])).toContain('"updated_by" =');
      expect(textOf(update?.[0])).toContain('"updated_at" =');
      expect(update?.[1]).toContain('su-1');
      expect(statements().at(-1)).toBe('commit');
    });
  });

  describe('cargos e remoção de membros', () => {
    it('bloqueia os vínculos da empresa e recusa rebaixar o último proprietário', async () => {
      respond([
        [
          'from "member"',
          [
            ['m-1', 'ana', 'owner'],
            ['m-2', 'bia', 'member'],
          ],
        ],
      ]);
      await expect(
        repository.changeMemberRole('org', 'm-1', 'admin', 'su-1', audit),
      ).resolves.toEqual({
        status: 'last-owner',
      });
      const lock = statements().find((sql) => sql.includes('from "member"'));
      expect(lock).toMatch(/for update$/);
      expect(statements().some((sql) => sql.startsWith('update "member"'))).toBe(false);
      expect(statements().some((sql) => sql.startsWith('insert into "superuser_audit_log"'))).toBe(
        false,
      );
    });

    it('rebaixa um proprietário quando há outro e audita na mesma transação', async () => {
      respond([
        [
          'from "member"',
          [
            ['m-1', 'ana', 'owner'],
            ['m-2', 'bia', 'admin,owner'],
          ],
        ],
      ]);
      await expect(
        repository.changeMemberRole('org', 'm-1', 'admin', 'su-1', audit),
      ).resolves.toEqual({
        status: 'ok',
        member: { id: 'm-1', userId: 'ana', role: 'owner' },
        previousRole: 'owner',
      });
      const sql = statements();
      const update = query.mock.calls.find(([statement]) =>
        textOf(statement).startsWith('update "member"'),
      );
      expect(textOf(update?.[0])).toContain('"updated_by" =');
      expect(update?.[1]).toContain('su-1');
      expect(sql[0]).toBe('begin');
      expect(sql.findIndex((text) => text.startsWith('update "member"'))).toBeLessThan(
        sql.findIndex((text) => text.startsWith('insert into "superuser_audit_log"')),
      );
      expect(sql.at(-1)).toBe('commit');
    });

    it('recusa remover o último proprietário e remove os demais membros', async () => {
      respond([
        [
          'from "member"',
          [
            ['m-1', 'ana', 'owner'],
            ['m-2', 'bia', 'member'],
          ],
        ],
      ]);
      await expect(repository.removeMember('org', 'm-1', audit)).resolves.toEqual({
        status: 'last-owner',
      });
      query.mockClear();
      await expect(repository.removeMember('org', 'm-2', audit)).resolves.toMatchObject({
        status: 'ok',
      });
      expect(statements().some((sql) => sql.startsWith('delete from "member"'))).toBe(true);
    });

    it('informa membro inexistente sem alterar nada', async () => {
      respond([['from "member"', []]]);
      await expect(repository.removeMember('org', 'm-9', audit)).resolves.toEqual({
        status: 'not-found',
      });
      expect(statements().some((sql) => sql.startsWith('delete'))).toBe(false);
    });
  });

  describe('papel de superusuário', () => {
    const revoke = { actor: 'cli', action: 'superuser.revoke' as const };

    it('serializa as alterações e recusa revogar o último superusuário', async () => {
      respond([
        ['pg_advisory_xact_lock', [[null]]],
        ['select "role" from "user"', [['superuser']]],
        ['count(', [[0]]],
      ]);
      await expect(repository.setRole('bia', 'user', revoke)).resolves.toBe('last-superuser');
      expect(statements()[1]).toContain('pg_advisory_xact_lock');
      expect(statements().some((sql) => sql.startsWith('update "user"'))).toBe(false);
    });

    it('revoga quando há outro superusuário e registra a auditoria', async () => {
      respond([
        ['select "role" from "user"', [['superuser']]],
        ['count(', [[1]]],
      ]);
      await expect(repository.setRole('bia', 'user', revoke)).resolves.toBe('ok');
      const insert = query.mock.calls.find(([statement]) =>
        textOf(statement).startsWith('insert into "superuser_audit_log"'),
      );
      expect(insert?.[1]).toEqual(expect.arrayContaining(['cli', 'superuser.revoke', 'bia']));
    });

    it('não altera nem audita quando o papel já é o pedido', async () => {
      respond([['select "role" from "user"', [['superuser']]]]);
      await expect(
        repository.setRole('bia', 'superuser', { actor: 'seed', action: 'superuser.grant' }),
      ).resolves.toBe('unchanged');
      expect(statements().some((sql) => sql.startsWith('insert'))).toBe(false);
    });
  });

  it('busca usuários e empresas por trecho literal, escapando curingas', async () => {
    respond([]);
    await repository.listUsers('50%_a', 0, 20);
    const lookup = query.mock.calls.find(([statement]) => textOf(statement).includes('ilike'));
    expect(lookup?.[1]).toEqual(expect.arrayContaining(['%50\\%\\_a%']));
  });
});
