import { customerResponseSchema } from './dto/customers.dto.js';
import type { Author, CustomerResponse } from './dto/customers.dto.js';
import type { CustomersRepository } from './customers.repository.js';

type StoredCustomer = NonNullable<Awaited<ReturnType<CustomersRepository['findById']>>>;

/** Nomes dos autores por id, como devolvidos por `CustomersRepository.findUserNames`. */
export type AuthorNames = ReadonlyMap<string, string>;

export function authorIds({ createdBy, updatedBy }: StoredCustomer) {
  return [...new Set([createdBy, updatedBy].filter((id): id is string => Boolean(id)))];
}

function toAuthor(id: string | null, names: AuthorNames): Author {
  const name = id ? names.get(id) : undefined;
  return id && name !== undefined ? { id, name } : null;
}

/** Registro do banco para a resposta: datas em ISO 8601 e autoria com o nome. */
export function toCustomerResponse(row: StoredCustomer, names: AuthorNames): CustomerResponse {
  const { address, createdAt, updatedAt, createdBy, updatedBy, ...customer } = row;
  return customerResponseSchema.parse({
    ...customer,
    // O `left join` sem endereço devolve as colunas nulas.
    address: address?.zipCode ? address : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    createdBy: toAuthor(createdBy, names),
    updatedBy: toAuthor(updatedBy, names),
  });
}
