import { providerResponseSchema, brandResponseSchema } from './dto/card-fees.dto.js';
import type { Author, ProviderResponse, BrandResponse, TaxRate } from './dto/card-fees.dto.js';

export function toRates(rates: readonly TaxRate[]): TaxRate[] {
  return rates
    .map(({ installments, ratePercent }) => ({ installments, ratePercent }))
    .sort((a, b) => a.installments - b.installments);
}

/**
 * Registro do banco: as datas chegam como `Date` e saem em ISO 8601; a autoria
 * chega como id e sai com o nome, buscado à parte em `names`.
 */
type Stored<T> = Omit<T, 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & {
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  updatedBy: string | null;
};

/** Nomes dos autores por id, como devolvidos por `CardFeesRepository.findUserNames`. */
export type AuthorNames = ReadonlyMap<string, string>;

/** Ids de autoria dos registros, sem repetição, para buscar os nomes de uma vez. */
export function authorIds(rows: readonly { createdBy: string | null; updatedBy: string | null }[]) {
  const ids = new Set<string>();
  for (const { createdBy, updatedBy } of rows) {
    if (createdBy) ids.add(createdBy);
    if (updatedBy) ids.add(updatedBy);
  }
  return [...ids];
}

function toAuthor(id: string | null, names: AuthorNames): Author {
  const name = id ? names.get(id) : undefined;
  return id && name !== undefined ? { id, name } : null;
}

function toAudit(row: Stored<unknown>, names: AuthorNames) {
  return {
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    createdBy: toAuthor(row.createdBy, names),
    updatedBy: toAuthor(row.updatedBy, names),
  };
}

export function toProviderResponse(
  provider: Stored<ProviderResponse>,
  names: AuthorNames,
): ProviderResponse {
  return providerResponseSchema.parse({
    id: provider.id,
    name: provider.name,
    logo: provider.logo,
    ...toAudit(provider, names),
  });
}

export function toBrandResponse(brand: Stored<BrandResponse>, names: AuthorNames): BrandResponse {
  return brandResponseSchema.parse({
    id: brand.id,
    providerId: brand.providerId,
    name: brand.name,
    channel: brand.channel,
    displayOrder: brand.displayOrder,
    logo: brand.logo,
    rates: toRates(brand.rates),
    ...toAudit(brand, names),
  });
}
