import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/**
 * Configuração da CLI do Prisma (migrações, geração do client e Studio).
 * A aplicação não lê este arquivo: a conexão dela vem do ConfigModule.
 * `prisma generate` não precisa do banco, por isso a URL é opcional aqui.
 */
export default defineConfig({
  schema: 'prisma/schema',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
