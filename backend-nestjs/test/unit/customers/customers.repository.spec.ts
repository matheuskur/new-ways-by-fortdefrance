import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CustomersRepository,
  containsPattern,
} from '../../../src/modules/customers/customers.repository.js';
import type { CustomerInput } from '../../../src/modules/customers/dto/customers.dto.js';
import type { DatabaseService } from '../../../src/shared/database/database.service.js';
import * as schema from '../../../src/shared/database/schemas/index.js';

const customerId = '019a1234-5678-7000-8000-123456789001';
const address = {
  zipCode: '90010000',
  street: 'Rua dos Andradas',
  number: null,
  complement: null,
  district: 'Centro Histórico',
  city: 'Porto Alegre',
  state: 'RS' as const,
};
const input: CustomerInput = {
  name: 'JOÃO DA SILVA',
  cpf: '52998224725',
  phone: '51996174061',
  email: null,
  birthDate: null,
  address,
};

type Statement = { text: string };

function setup(rows: (statement: Statement) => unknown[][] = () => []) {
  const query = vi.fn(async (statement: Statement, _values?: unknown[]) => ({
    rows: rows(statement),
  }));
  const db = drizzle({ client: { query } as unknown as Pool, schema });
  const statements = () =>
    query.mock.calls.map(([statement, values]) => ({ ...statement, values }));
  return { query, statements, repository: new CustomersRepository({ db } as DatabaseService) };
}

describe('containsPattern', () => {
  it('escapa curingas e a barra para valerem como texto', () => {
    expect(containsPattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});

describe('CustomersRepository (PostgreSQL simulado)', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup((statement) =>
      statement.text.startsWith('insert into "customers"') ||
      statement.text.startsWith('update "customers"')
        ? [[customerId]]
        : statement.text.includes('count(')
          ? [[0]]
          : [],
    );
  });

  it('filtra pela empresa e esconde excluídos em toda leitura e escrita', async () => {
    await ctx.repository.list('org-test', undefined, 0, 20);
    await ctx.repository.findById('org-test', customerId);
    await ctx.repository.findIdByCpf('org-test', input.cpf);
    await ctx.repository.softDelete('org-test', customerId, 'user-1');
    for (const statement of ctx.statements()) {
      expect(statement.text).toContain('"customers"."organization_id" =');
      expect(statement.text).toContain('"customers"."deleted_at" is null');
      expect(statement.values).toContain('org-test');
    }
  });

  it('busca por "contém" no nome e no e-mail sem acentos, com o termo escapado', async () => {
    await ctx.repository.list('org-test', 'joão_50%', 2, 20);
    const [select, total] = ctx.statements();
    for (const statement of [select!, total!]) {
      expect(statement.text).toContain('unaccent("customers"."name") ilike unaccent($');
      expect(statement.text).toContain('unaccent("customers"."email") ilike unaccent($');
      expect(statement.text).not.toContain('"customers"."cpf" ilike');
      expect(statement.values).toContain('%joão\\_50\\%%');
    }
    expect(select!.text).toMatch(/order by "customers"\."name" asc, "customers"\."id" asc/);
    expect(select!.values).toEqual(expect.arrayContaining([20, 40]));
  });

  it('procura também no CPF e no celular quando o termo só tem dígitos e pontuação', async () => {
    await ctx.repository.list('org-test', '529.982', 0, 20);
    const [select] = ctx.statements();
    expect(select!.text).toContain('"customers"."cpf" ilike $');
    expect(select!.text).toContain('"customers"."phone" ilike $');
    expect(select!.values).toContain('%529982%');
  });

  it('cria cliente e endereço com a autoria na mesma transação', async () => {
    await expect(ctx.repository.create('org-test', input, 'user-1')).resolves.toBe(customerId);
    const texts = ctx.statements().map((statement) => statement.text);
    expect(texts).toEqual([
      'begin',
      expect.stringMatching(/^insert into "customers"/),
      expect.stringMatching(/^insert into "customer_addresses"/),
      'commit',
    ]);
    const [, customer, addressInsert] = ctx.statements();
    expect(customer!.values).toContain('org-test');
    expect(customer!.values!.filter((value) => value === 'user-1')).toHaveLength(2);
    expect(addressInsert!.values).toContain(customerId);
  });

  it('não grava endereço quando o cliente vem sem ele', async () => {
    await ctx.repository.create('org-test', { ...input, address: null }, 'user-1');
    expect(ctx.statements().map((statement) => statement.text)).not.toContainEqual(
      expect.stringContaining('customer_addresses'),
    );
  });

  it('edita o cliente e faz upsert do endereço, ou o remove quando vem nulo', async () => {
    await expect(ctx.repository.update('org-test', customerId, input, 'user-1')).resolves.toBe(
      customerId,
    );
    let [, update, upsert] = ctx.statements();
    expect(update!.text).toMatch(/^update "customers" set .*"updated_by" = \$\d+/);
    expect(update!.text.split(' where ')[0]).not.toContain('"created_by"');
    expect(update!.text).toContain('"customers"."organization_id" =');
    expect(upsert!.text).toMatch(/^insert into "customer_addresses"/);
    expect(upsert!.text).toContain('on conflict ("customer_id") do update');

    ctx.query.mockClear();
    await ctx.repository.update('org-test', customerId, { ...input, address: null }, 'user-1');
    [, update, upsert] = ctx.statements();
    expect(upsert!.text).toMatch(/^delete from "customer_addresses"/);
  });

  it('não toca no endereço quando o cliente não existe na empresa', async () => {
    const empty = setup();
    await expect(
      empty.repository.update('org-test', customerId, input, 'user-1'),
    ).resolves.toBeUndefined();
    expect(empty.statements().map((statement) => statement.text)).toEqual([
      'begin',
      expect.stringMatching(/^update "customers"/),
      'commit',
    ]);
  });

  it('exclui logicamente, registrando quem excluiu', async () => {
    await ctx.repository.softDelete('org-test', customerId, 'user-1');
    const [statement] = ctx.statements();
    expect(statement!.text).toMatch(/^update "customers" set .*"deleted_at" = .*"deleted_by" = /);
    expect(statement!.values).toContain('user-1');
  });
});
