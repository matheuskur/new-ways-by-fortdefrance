import 'reflect-metadata';
import { HttpException, Module } from '@nestjs/common';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { validateEnv } from './shared/config/env.js';
import { SuperuserRolesModule } from './modules/superuser/superuser-roles.module.js';
import { SuperuserRolesService } from './modules/superuser/superuser-roles.service.js';

/**
 * Concede ou revoga superusuário pelo terminal do servidor:
 *   pnpm superuser:grant <email>
 *   pnpm superuser:revoke <email>
 * Não é registrado na API. Usa a mesma regra da tela: conta confirmada, ao menos
 * um superusuário, auditoria com autor `cli` e aviso a todos os superusuários.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      skipProcessEnv: true,
      validate: validateEnv,
    }),
    SuperuserRolesModule,
  ],
})
class SuperuserCliModule {}

const usage = 'Uso: pnpm superuser:grant <email> | pnpm superuser:revoke <email>';
const [command, rawEmail, ...extra] = process.argv.slice(2);
const email = z.email().safeParse(rawEmail?.trim().toLowerCase());

if ((command !== 'grant' && command !== 'revoke') || !email.success || extra.length) {
  console.error(usage);
  process.exitCode = 1;
} else {
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(SuperuserCliModule, {
      logger: ['error'],
      abortOnError: false,
    });
    const roles = app.get(SuperuserRolesService);
    const result =
      command === 'grant'
        ? await roles.grant(email.data, { kind: 'cli' })
        : await roles.revokeByEmail(email.data, { kind: 'cli' });
    const messages = {
      granted: `${email.data} agora é superusuário. Todos os superusuários foram avisados.`,
      revoked: `${email.data} não é mais superusuário. Todos os superusuários foram avisados.`,
      unchanged:
        command === 'grant'
          ? `${email.data} já é superusuário. Nada foi alterado.`
          : `${email.data} não é superusuário. Nada foi alterado.`,
    };
    console.info(messages[result]);
  } catch (error) {
    // Somente mensagens previstas; nunca detalhes do banco ou da conexão.
    if (error instanceof HttpException) {
      const body = error.getResponse();
      console.error(
        typeof body === 'object' && 'message' in body ? String(body.message) : error.message,
      );
    } else {
      console.error(
        'Falha ao alterar o superusuário. Confira o ambiente, a conexão e as migrações do banco.',
      );
    }
    process.exitCode = 1;
  } finally {
    await app?.close();
  }
}
