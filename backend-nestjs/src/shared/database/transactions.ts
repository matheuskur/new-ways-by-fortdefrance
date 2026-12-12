import { setTimeout as sleep } from 'node:timers/promises';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { isWriteConflict } from './prisma-errors.js';

/** Cliente recebido dentro de `$transaction`, para os métodos que participam dela. */
export type PrismaTransaction = Prisma.TransactionClient;

/**
 * Tempo máximo de uma transação interativa. O padrão do Prisma (5 s) é curto
 * para transações que esperam o S3 ou o Better Auth.
 */
export const TRANSACTION_TIMEOUT_MS = 15_000;

const MAX_ATTEMPTS = 3;

/**
 * Executa `operation` numa transação Serializable e a repete quando o PostgreSQL
 * a cancela por conflito com outra transação simultânea (P2034).
 *
 * É assim que as regras do tipo "sempre resta um proprietário" ficam corretas
 * sob concorrência: duas transações que leem o mesmo conjunto e o alteram não
 * terminam juntas; uma delas é repetida e vê a alteração da outra.
 *
 * Como a operação pode rodar mais de uma vez, ela não deve ter efeitos fora do
 * banco (e-mails, S3): faça-os depois que a transação terminar.
 */
export async function runSerializable<T>(
  prisma: PrismaClient,
  operation: (tx: PrismaTransaction) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: TRANSACTION_TIMEOUT_MS,
      });
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || !isWriteConflict(error)) throw error;
      // Espera curta e aleatória para as transações não colidirem de novo.
      await sleep(10 + Math.random() * 40 * attempt);
    }
  }
}
