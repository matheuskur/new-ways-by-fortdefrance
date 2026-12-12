import { Prisma } from '../../generated/prisma/client.js';

function hasCode(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

/** Registro não encontrado por `update`/`delete` com `where` único (P2025). */
export function isNotFound(error: unknown) {
  return hasCode(error, 'P2025');
}

/**
 * Violação de restrição única (P2002). Com `model`, só a do modelo informado
 * (por exemplo, `Customer`), para não confundir com a de um registro relacionado.
 */
export function isUniqueViolation(error: unknown, model?: string) {
  if (!hasCode(error, 'P2002')) return false;
  return !model || (error as Prisma.PrismaClientKnownRequestError).meta?.modelName === model;
}

/** Chave estrangeira sem o registro referenciado, ou com dependentes (P2003). */
export function isForeignKeyViolation(error: unknown) {
  return hasCode(error, 'P2003');
}

/**
 * Transação cancelada por conflito de escrita ou deadlock. Chega como P2034
 * quando o conflito aparece numa consulta e como erro do adaptador do driver
 * (`TransactionWriteConflict`) quando aparece no COMMIT.
 */
export function isWriteConflict(error: unknown) {
  if (hasCode(error, 'P2034')) return true;
  return (
    error instanceof Error &&
    error.name === 'DriverAdapterError' &&
    (error.cause as { kind?: unknown } | undefined)?.kind === 'TransactionWriteConflict'
  );
}

/** Converte "não encontrado" em `null`; outros erros continuam sendo lançados. */
export async function nullIfNotFound<T>(operation: Promise<T>): Promise<T | null> {
  try {
    return await operation;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}
