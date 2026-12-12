import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { DatabaseService } from '../../shared/database/database.service.js';
import { user } from '../../shared/database/schemas/auth.schema.js';
import { customerAddresses, customers } from '../../shared/database/schemas/customers.schema.js';
import type { CustomerAddressInput, CustomerInput } from './dto/customers.dto.js';

/** Padrão de `ilike` que contém o termo, com `%`, `_` e `\` tratados como texto. */
export function containsPattern(value: string) {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * Filtro da busca. Nome e e-mail são comparados sem acentos e sem caixa. Um termo
 * só de dígitos e pontuação ("123.456", "(51) 9961") também procura no CPF e no
 * celular, que são gravados só com dígitos.
 */
export function customerSearchFilter(search: string | undefined): SQL | undefined {
  const term = search?.trim();
  if (!term) return undefined;
  const pattern = containsPattern(term);
  const conditions: (SQL | undefined)[] = [
    sql`unaccent(${customers.name}) ilike unaccent(${pattern})`,
    sql`unaccent(${customers.email}) ilike unaccent(${pattern})`,
  ];
  const digits = term.replace(/\D/g, '');
  if (digits && /^[\d\s.\-()/]+$/.test(term)) {
    const digitsPattern = containsPattern(digits);
    conditions.push(ilike(customers.cpf, digitsPattern), ilike(customers.phone, digitsPattern));
  }
  return or(...conditions);
}

const customerColumns = {
  id: customers.id,
  name: customers.name,
  cpf: customers.cpf,
  phone: customers.phone,
  email: customers.email,
};

const addressColumns = {
  zipCode: customerAddresses.zipCode,
  street: customerAddresses.street,
  number: customerAddresses.number,
  complement: customerAddresses.complement,
  district: customerAddresses.district,
  city: customerAddresses.city,
  state: customerAddresses.state,
};

@Injectable()
export class CustomersRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  /** Clientes não excluídos da empresa, por nome, com o total para a paginação. */
  async list(organizationId: string, search: string | undefined, page: number, pageSize: number) {
    const filter = and(
      eq(customers.organizationId, organizationId),
      isNull(customers.deletedAt),
      customerSearchFilter(search),
    );
    const [rows, [totals]] = await Promise.all([
      this.db
        .select({
          ...customerColumns,
          city: customerAddresses.city,
          state: customerAddresses.state,
        })
        .from(customers)
        .leftJoin(customerAddresses, eq(customerAddresses.customerId, customers.id))
        .where(filter)
        .orderBy(asc(customers.name), asc(customers.id))
        .limit(pageSize)
        .offset(page * pageSize),
      this.db.select({ total: count() }).from(customers).where(filter),
    ]);
    return { rows, total: totals?.total ?? 0 };
  }

  /** Cliente não excluído da empresa, com o endereço (nulo quando não há). */
  async findById(organizationId: string, id: string) {
    const [row] = await this.db
      .select({
        ...customerColumns,
        birthDate: customers.birthDate,
        createdAt: customers.createdAt,
        updatedAt: customers.updatedAt,
        createdBy: customers.createdBy,
        updatedBy: customers.updatedBy,
        address: addressColumns,
      })
      .from(customers)
      .leftJoin(customerAddresses, eq(customerAddresses.customerId, customers.id))
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.id, id),
          isNull(customers.deletedAt),
        ),
      )
      .limit(1);
    return row;
  }

  /** Id do cliente não excluído com o CPF, para indicar o cadastro existente no conflito. */
  async findIdByCpf(organizationId: string, cpf: string) {
    const [row] = await this.db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.cpf, cpf),
          isNull(customers.deletedAt),
        ),
      )
      .limit(1);
    return row?.id;
  }

  /** Cria o cliente e o endereço na mesma transação. */
  create(organizationId: string, { address, ...data }: CustomerInput, actorId: string) {
    return this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(customers)
        .values({ ...data, organizationId, createdBy: actorId, updatedBy: actorId })
        .returning({ id: customers.id });
      if (!created) throw new Error('A criação do cliente não devolveu o registro.');
      if (address) {
        await tx
          .insert(customerAddresses)
          .values({ ...address, customerId: created.id, createdBy: actorId, updatedBy: actorId });
      }
      return created.id;
    });
  }

  /**
   * Edita o cliente e substitui o endereço na mesma transação: `null` remove o
   * endereço; caso contrário, cria ou atualiza. Devolve `undefined` se o cliente
   * não existe na empresa ou foi excluído.
   */
  update(organizationId: string, id: string, { address, ...data }: CustomerInput, actorId: string) {
    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(customers)
        .set({ ...data, updatedBy: actorId })
        .where(
          and(
            eq(customers.organizationId, organizationId),
            eq(customers.id, id),
            isNull(customers.deletedAt),
          ),
        )
        .returning({ id: customers.id });
      if (!updated) return undefined;
      await this.saveAddress(tx, updated.id, address, actorId);
      return updated.id;
    });
  }

  private async saveAddress(
    tx: Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0],
    customerId: string,
    address: CustomerAddressInput | null,
    actorId: string,
  ) {
    if (!address) {
      await tx.delete(customerAddresses).where(eq(customerAddresses.customerId, customerId));
      return;
    }
    await tx
      .insert(customerAddresses)
      .values({ ...address, customerId, createdBy: actorId, updatedBy: actorId })
      .onConflictDoUpdate({
        target: customerAddresses.customerId,
        set: { ...address, updatedBy: actorId, updatedAt: new Date() },
      });
  }

  /** Exclusão lógica: o cliente some das telas, e o CPF fica livre para novo cadastro. */
  async softDelete(organizationId: string, id: string, actorId: string) {
    const [deleted] = await this.db
      .update(customers)
      .set({ deletedAt: new Date(), deletedBy: actorId })
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.id, id),
          isNull(customers.deletedAt),
        ),
      )
      .returning({ id: customers.id });
    return deleted;
  }

  /**
   * Nomes dos autores para exibir a autoria. Inclui contas excluídas logicamente,
   * que continuam no banco. Ids sem conta ficam de fora.
   */
  async findUserNames(ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.id, [...ids]));
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
