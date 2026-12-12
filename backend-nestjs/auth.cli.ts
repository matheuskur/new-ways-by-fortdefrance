import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './src/generated/prisma/client.js';
import { createAuth } from './src/modules/auth/auth.factory.js';
import { validateEnv } from './src/shared/config/env.js';
import type { Environment } from './src/shared/config/env.js';

const env = validateEnv(process.env);
// A CLI só gera e confere o schema; nenhum e-mail é enviado.
const noEmails = {
  sendPasswordReset: async () => {},
  sendEmailVerification: async () => {},
  sendInvitation: async () => {},
  sendMemberRoleChanged: async () => {},
};
// O cliente conecta só na primeira consulta: gerar e conferir o schema não usa o banco.
export const auth = createAuth(
  new ConfigService<Environment, true>(env),
  new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) }),
  noEmails,
);
