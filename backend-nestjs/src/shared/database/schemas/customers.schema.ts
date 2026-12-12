import { relations, sql } from 'drizzle-orm';
import { check, date, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { authorship } from './authorship.js';
import { organization } from './organization.schema.js';

/**
 * Clientes da empresa. CPF, celular e CEP ficam só com dígitos; a formatação é
 * do frontend. Exclusão lógica, porque as futuras ordens de serviço vão
 * referenciar o cliente: o CPF só é único entre os clientes não excluídos.
 */
export const customers = pgTable(
  'customers',
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    cpf: text().notNull(),
    phone: text().notNull(),
    email: text(),
    birthDate: date('birth_date', { mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ...authorship(),
    // `deletedBy` é o id de quem excluiu, sem chave estrangeira (como a autoria).
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletedBy: text('deleted_by'),
  },
  (table) => [
    uniqueIndex('customers_organization_cpf_key')
      .on(table.organizationId, table.cpf)
      .where(sql`${table.deletedAt} is null`),
    check('customers_cpf_check', sql`${table.cpf} ~ '^\\d{11}$'`),
    check('customers_phone_check', sql`${table.phone} ~ '^\\d{2}9\\d{8}$'`),
  ],
);

/** Endereço do cliente (no máximo um), removido junto com ele. */
export const customerAddresses = pgTable(
  'customer_addresses',
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    customerId: uuid('customer_id')
      .notNull()
      .unique()
      .references(() => customers.id, { onDelete: 'cascade' }),
    zipCode: text('zip_code').notNull(),
    street: text().notNull(),
    // Nulo quando o endereço não tem número (exibido como "S/N").
    number: text(),
    complement: text(),
    district: text().notNull(),
    city: text().notNull(),
    state: text().notNull(),
    // Reservado para o preenchimento pelo ViaCEP, que devolve o código do IBGE.
    ibgeCode: text('ibge_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ...authorship(),
  },
  (table) => [
    check('customer_addresses_zip_code_check', sql`${table.zipCode} ~ '^\\d{8}$'`),
    check('customer_addresses_number_check', sql`${table.number} ~ '^\\d+$'`),
    check('customer_addresses_state_check', sql`${table.state} ~ '^[A-Z]{2}$'`),
  ],
);

export const customersRelations = relations(customers, ({ one }) => ({
  address: one(customerAddresses),
}));

export const customerAddressesRelations = relations(customerAddresses, ({ one }) => ({
  customer: one(customers, {
    fields: [customerAddresses.customerId],
    references: [customers.id],
  }),
}));
