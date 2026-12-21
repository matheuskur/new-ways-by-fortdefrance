import { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { CustomersRepository } from '../../src/modules/customers/customers.repository.js';
import { SuperuserRepository } from '../../src/modules/superuser/superuser.repository.js';
import type { Environment } from '../../src/shared/config/env.js';
import { seedCardFees } from '../../src/shared/database/seeds/card-fees.seed.js';
import { InitialSeedService } from '../../src/shared/database/seeds/initial-seed.service.js';
import { clearDatabase, createTestPrisma, createUserAndOrganization } from './database.js';

const prisma = createTestPrisma();
const customers = new CustomersRepository(prisma);
const superusers = new SuperuserRepository(prisma);
afterAll(() => prisma.$disconnect());
beforeEach(() => clearDatabase(prisma));

const person = (name: string, document: string, email: string | null = null) => ({
  type: 'person' as const,
  name,
  document,
  phone: '51996174061',
  email,
  birthDate: null,
  address: null,
});

describe('busca de clientes', () => {
  let organizationId: string;
  const names = async (search: string) =>
    (await customers.list(organizationId, search, 0, 20)).rows.map((row) => row.name);

  beforeEach(async () => {
    ({
      organization: { id: organizationId },
    } = await createUserAndOrganization(prisma));
    await customers.create(organizationId, person('JOÃO CONCEIÇÃO', '52998224725'), 'u');
    await customers.create(organizationId, person('ANA 100% SILVA', '11144477735'), 'u');
    await customers.create(
      organizationId,
      person('BRUNO', '39053344705', 'Bruno_Lima@Example.com'),
      'u',
    );
  });

  it('ignora acentos e maiúsculas no nome, como antes com unaccent', async () => {
    await expect(names('joao conceicao')).resolves.toEqual(['JOÃO CONCEIÇÃO']);
    await expect(names('Conceição')).resolves.toEqual(['JOÃO CONCEIÇÃO']);
  });

  it('trata % e _ como texto, não como curingas', async () => {
    await expect(names('100%')).resolves.toEqual(['ANA 100% SILVA']);
    await expect(names('%')).resolves.toEqual(['ANA 100% SILVA']);
    await expect(names('bruno_lima')).resolves.toEqual(['BRUNO']);
    await expect(names('bruno_')).resolves.toEqual(['BRUNO']);
    await expect(names('_')).resolves.toEqual(['BRUNO']);
  });

  it('acha pelo CPF ou celular com pontuação', async () => {
    await expect(names('529.982')).resolves.toEqual(['JOÃO CONCEIÇÃO']);
    expect(await names('(51) 99617')).toHaveLength(3);
  });

  it('acha pessoa jurídica pelo nome fantasia e pelo CNPJ alfanumérico em minúsculas', async () => {
    await customers.create(
      organizationId,
      {
        type: 'company',
        name: 'MARISETE DE OLIVEIRA KUR',
        document: '12ABC34501DE35',
        tradeName: 'FORT DE FRANCE',
        stateRegistration: 'ISENTO',
        phone: '5121216600',
        email: null,
        address: null,
      },
      'u',
    );
    await expect(names('fort de france')).resolves.toEqual(['MARISETE DE OLIVEIRA KUR']);
    await expect(names('12.abc.345')).resolves.toEqual(['MARISETE DE OLIVEIRA KUR']);
  });

  it('não lista excluídos nem clientes de outra empresa', async () => {
    const other = await createUserAndOrganization(prisma);
    await customers.create(other.organization.id, person('JOÃO OUTRO', '52998224725'), 'u');
    const id = await customers.findIdByDocument(organizationId, '11144477735');
    await customers.softDelete(organizationId, id!, 'u');
    await expect(names('')).resolves.toEqual(['BRUNO', 'JOÃO CONCEIÇÃO']);
  });
});

describe('busca do superusuário', () => {
  it('trata curingas como texto e ignora maiúsculas', async () => {
    const { user } = await createUserAndOrganization(prisma);
    await prisma.user.update({ where: { id: user.id }, data: { name: 'Maria 50%' } });
    await createUserAndOrganization(prisma);

    const found = async (search: string) =>
      (await superusers.listUsers(search, 'all', 0, 20)).users.map((row) => row.id);
    await expect(found('MARIA 50%')).resolves.toEqual([user.id]);
    await expect(found('%')).resolves.toEqual([user.id]);
  });
});

describe('seeds', () => {
  it('as taxas iniciais são idempotentes por empresa', async () => {
    const { organization } = await createUserAndOrganization(prisma);
    await expect(seedCardFees(prisma, organization.id)).resolves.toBe(3);
    await expect(seedCardFees(prisma, organization.id)).resolves.toBe(0);
    await expect(prisma.taxProvider.count()).resolves.toBe(1);
    await expect(prisma.taxBrand.count()).resolves.toBe(3);
  });

  it('o seed inicial cria tudo uma vez e não muda nada ao reexecutar', async () => {
    const config = new ConfigService<Environment, true>({
      INITIAL_USER_NAME: 'Admin',
      INITIAL_USER_EMAIL: 'admin@example.com',
      INITIAL_USER_PASSWORD: 'example-password',
      INITIAL_ORGANIZATION_NAME: 'Matriz',
      INITIAL_ORGANIZATION_SLUG: 'matriz',
    });
    const seed = new InitialSeedService(config, prisma);

    await expect(seed.run()).resolves.toBe(true);
    await expect(seed.run()).resolves.toBe(false);
    await expect(prisma.user.count()).resolves.toBe(1);
    await expect(prisma.account.count({ where: { providerId: 'credential' } })).resolves.toBe(1);
    await expect(
      prisma.member.findMany({ select: { role: true, organization: { select: { slug: true } } } }),
    ).resolves.toEqual(
      expect.arrayContaining([
        { role: 'owner', organization: { slug: 'matriz' } },
        { role: 'member', organization: { slug: 'outra-empresa' } },
      ]),
    );
  });
});
