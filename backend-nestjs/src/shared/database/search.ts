/**
 * Escapa os curingas do LIKE (`%`, `_` e `\`) para usar o termo em `contains`,
 * `startsWith` ou `endsWith` do Prisma, que não os escapa: a busca é sempre
 * pelo trecho literal digitado.
 */
export function escapeLike(term: string) {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Texto sem acentos e em minúsculas, para buscas que ignoram acentos e caixa. */
export function normalizeSearch(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
