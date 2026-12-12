import { vi } from 'vitest';
import type { Mock } from 'vitest';
import type { PrismaService } from '../../src/shared/database/prisma.service.js';

/** Métodos de um modelo simulado (`findMany`, `update`...), criados sob demanda. */
export type ModelMock = Record<string, Mock>;

export type PrismaMock = Record<string, ModelMock> & {
  /** Recebe a lista de consultas ou o callback da transação interativa (com o próprio mock como `tx`). */
  $transaction: Mock;
};

/**
 * Prisma simulado: qualquer `prisma.<modelo>.<método>` é um `vi.fn()` que
 * devolve `null` até o teste definir outro retorno. `$transaction` executa o
 * callback com o mesmo mock, então `tx.<modelo>` e `prisma.<modelo>` são iguais.
 */
export function createPrismaMock() {
  const models = new Map<string, ModelMock>();
  const model = (name: string) => {
    let methods = models.get(name);
    if (!methods) {
      const created: ModelMock = {};
      methods = new Proxy(created, {
        get: (target, method: string) => (target[method] ??= vi.fn(async () => null)),
      });
      models.set(name, methods);
    }
    return methods;
  };
  const prisma = new Proxy({} as PrismaMock, {
    get: (_target, key: string) => (key === '$transaction' ? $transaction : model(key)),
  });
  const $transaction = vi.fn(async (operation: unknown) =>
    Array.isArray(operation)
      ? Promise.all(operation)
      : (operation as (tx: PrismaMock) => Promise<unknown>)(prisma),
  );
  return { prisma, service: prisma as unknown as PrismaService };
}
