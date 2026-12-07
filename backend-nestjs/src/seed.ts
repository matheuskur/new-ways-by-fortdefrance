import { organization } from './shared/database/schemas/organization.schema.js';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { DatabaseService } from './shared/database/database.service.js';
import { SeedsModule } from './shared/database/seeds/seeds.module.js';
import { InitialSeedService } from './shared/database/seeds/initial-seed.service.js';
import { seedCardFees } from './shared/database/seeds/card-fees.seed.js';
import { ConfigService } from '@nestjs/config';
import type { Environment } from './shared/config/env.js';
import { SuperuserRolesService } from './modules/superuser/superuser-roles.service.js';

let app: INestApplicationContext | undefined;
try {
  app = await NestFactory.createApplicationContext(SeedsModule, {
    logger: false,
    abortOnError: false,
  });
  // Todos os seeds são chamados aqui, em ordem, somente pelo comando db:seed.
  const initialChanged = await app.get(InitialSeedService).run();
  console.info(
    initialChanged ? 'Dados iniciais criados ou atualizados.' : 'Dados iniciais já cadastrados.',
  );
  // O usuário inicial é superusuário; o acesso só vale depois de confirmar o e-mail.
  const initialEmail = app
    .get<ConfigService<Environment, true>>(ConfigService)
    .get('INITIAL_USER_EMAIL', { infer: true });
  if (!initialEmail) throw new Error('INITIAL_USER_EMAIL ausente.');
  const promoted = await app.get(SuperuserRolesService).grant(initialEmail, { kind: 'seed' });
  console.info(
    promoted === 'granted'
      ? 'Usuário inicial promovido a superusuário.'
      : 'Usuário inicial já é superusuário.',
  );
  const database = app.get(DatabaseService);
  const organizations = await database.db.select({ id: organization.id }).from(organization);
  let brandsCreated = 0;
  for (const company of organizations) brandsCreated += await seedCardFees(database, company.id);
  console.info(
    `Taxas de cartão: ${brandsCreated} bandeira(s) criada(s); bandeiras existentes preservadas.`,
  );
  console.info('Seeds concluídos.');
} catch {
  console.error(
    'Falha nos seeds. Confira o ambiente, INITIAL_USER_*, INITIAL_ORGANIZATION_*, a conexão e as migrações do banco.',
  );
  process.exitCode = 1;
} finally {
  await app?.close();
}
