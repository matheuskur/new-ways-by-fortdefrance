import { execFileSync } from 'node:child_process';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/**
 * Imagem do PostgreSQL dos testes. O padrão é a versão recomendada (18); para a
 * mínima aceita, rode com `TEST_POSTGRES_IMAGE=postgres:15-alpine`.
 */
const image = process.env.TEST_POSTGRES_IMAGE ?? 'postgres:18-alpine';

/** Sobe um PostgreSQL descartável e aplica todas as migrações do Prisma. */
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer(image).start();
  const databaseUrl = container.getConnectionUri();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
  });
  project.provide('databaseUrl', databaseUrl);
  return async () => {
    await container.stop();
  };
}
