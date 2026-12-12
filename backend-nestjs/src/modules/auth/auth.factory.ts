import { ConfigService } from '@nestjs/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import type { Environment } from '../../shared/config/env.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { AuthEmailSender } from './auth-emails.service.js';
import { createAuthOptions } from './auth.options.js';

export function createAuth(
  config: ConfigService<Environment, true>,
  prisma: PrismaClient,
  emails: AuthEmailSender,
) {
  return betterAuth({
    ...createAuthOptions(config, emails),
    database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = Auth['$Infer']['Session'];
