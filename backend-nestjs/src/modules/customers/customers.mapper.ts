import { customerResponseSchema } from './dto/customers.dto.js';
import type { Author, CustomerResponse } from './dto/customers.dto.js';
import type { StoredCustomer } from './customers.repository.js';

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
  const { birthDate, createdAt, updatedAt, createdBy, updatedBy, ...customer } = row;
  return customerResponseSchema.parse({
    ...customer,
    // Coluna `date`: o Prisma devolve meia-noite UTC; a API usa "AAAA-MM-DD".
    birthDate: birthDate?.toISOString().slice(0, 10) ?? null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    createdBy: toAuthor(createdBy, names),
    updatedBy: toAuthor(updatedBy, names),
  });
}
