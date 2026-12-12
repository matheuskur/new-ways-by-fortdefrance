import { Prisma } from '../src/generated/prisma/client.js';

/** Erro como o Prisma Client lança, para simular falhas do banco nos testes. */
export function prismaError(code: string, modelName?: string) {
  return new Prisma.PrismaClientKnownRequestError('Erro simulado do banco.', {
    code,
    clientVersion: 'test',
    meta: modelName ? { modelName } : undefined,
  });
}
