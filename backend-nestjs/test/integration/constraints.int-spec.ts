import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../../src/shared/database/prisma-errors.js';
import { clearDatabase, createTestPrisma, createUserAndOrganization } from './database.js';

// Restrições que ficam no banco (migrações), e não no schema do Prisma.
const prisma = createTestPrisma();
afterAll(() => prisma.$disconnect());

let organizationId: string;
let userId: string;
beforeEach(async () => {
  await clearDatabase(prisma);
  const created = await createUserAndOrganization(prisma);
  organizationId = created.organization.id;
  userId = created.user.id;
});

const customer = () => ({
  organizationId,
  type: 'person' as const,
  name: 'JOÃO DA SILVA',
  searchName: 'joao da silva',
  document: '52998224725',
  phone: '51996174061',
});
const company = () => ({
  organizationId,
  type: 'company' as const,
  name: 'FORT DE FRANCE LTDA',
  searchName: 'fort de france ltda',
  document: '12ABC34501DE35',
  phone: '5121216600',
  stateRegistration: 'ISENTO',
});
const address = {
  zipCode: '90010000',
  street: 'Rua dos Andradas',
  number: '100',
  district: 'Centro',
  city: 'Porto Alegre',
  state: 'RS',
};

describe('CHECK constraints', () => {
  it('recusam documento e telefone fora do formato do tipo', async () => {
    for (const data of [
      { ...customer(), document: '123' },
      { ...customer(), document: '23277143000140' },
      { ...customer(), phone: '5133334444' },
      { ...customer(), tradeName: 'X' },
      { ...customer(), stateRegistration: 'ISENTO' },
      { ...company(), document: '52998224725' },
      { ...company(), document: '12abc34501de35' },
      { ...company(), document: '12.ABC.345/01DE-35' },
      { ...company(), phone: '513333444' },
      { ...company(), birthDate: new Date('1990-01-01') },
      { ...company(), stateRegistration: null },
    ])
      await expect(prisma.customer.create({ data })).rejects.toThrow(/customers_type_check/);
  });

  it('aceitam pessoa jurídica com CNPJ alfanumérico, fixo e inscrição estadual', async () => {
    await expect(
      prisma.customer.create({
        data: { ...company(), tradeName: 'FORT', stateRegistration: '0960123456' },
      }),
    ).resolves.toMatchObject({ type: 'company' });
    await expect(
      prisma.customer.create({
        data: { ...company(), document: '23277143000140', stateRegistration: 'ISENTO' },
      }),
    ).resolves.toBeTruthy();
    for (const stateRegistration of ['1', '096/0123456', 'isento'])
      await expect(
        prisma.customer.create({
          data: { ...company(), document: '00000000000191', stateRegistration },
        }),
      ).rejects.toThrow(/customers_state_registration_check/);
  });

  it('não levam os dados da linha recusada para a mensagem do erro, que pode ir ao log', async () => {
    const error = await prisma.customer.create({ data: { ...customer(), document: '123' } }).then(
      () => new Error('não recusou'),
      (e: Error) => e,
    );
    expect(error.message).toContain('customers_type_check');
    expect(error.message).not.toContain(customer().phone);
    expect(error.message).not.toContain('JOÃO');
  });

  it('recusam CEP, bairro, número, UF e país fora das regras do endereço', async () => {
    const { id: customerId } = await prisma.customer.create({ data: customer() });
    for (const [field, value, constraint] of [
      ['zipCode', '90010-000', 'customer_addresses_location_check'],
      ['zipCode', null, 'customer_addresses_location_check'],
      ['district', null, 'customer_addresses_location_check'],
      ['number', '100A', 'customer_addresses_number_check'],
      ['state', 'rs', 'customer_addresses_location_check'],
      ['country', ' ', 'customer_addresses_location_check'],
    ] as const) {
      await expect(
        prisma.customerAddress.create({ data: { ...address, customerId, [field]: value } }),
      ).rejects.toThrow(new RegExp(constraint));
    }
  });

  it('aceitam endereço no exterior só com país, rua e cidade', async () => {
    const { id: customerId } = await prisma.customer.create({ data: customer() });
    await expect(
      prisma.customerAddress.create({
        data: { customerId, street: 'Rua Augusta', city: 'Lisboa', country: 'Portugal' },
      }),
    ).resolves.toMatchObject({ zipCode: null, district: null, state: null });
  });

  it('exigem tipo e tamanho positivo nas imagens prontas', async () => {
    await expect(prisma.userImage.create({ data: { userId, status: 'ready' } })).rejects.toThrow(
      /user_images_ready_metadata/,
    );
    await expect(prisma.userImage.create({ data: { userId, size: 0 } })).rejects.toThrow(
      /user_images_size_positive/,
    );
    await expect(
      prisma.image.create({ data: { organizationId, keyPrefix: 'logos', status: 'ready' } }),
    ).rejects.toThrow(/images_ready_metadata/);
  });

  it('exigem ao menos uma taxa na bandeira', async () => {
    const provider = await prisma.taxProvider.create({ data: { organizationId, name: 'P' } });
    await expect(
      prisma.taxBrand.create({
        data: { organizationId, providerId: provider.id, name: 'B', channel: 'C', rates: [] },
      }),
    ).rejects.toThrow(/tax_brands_rates_check/);
  });
});

describe('documento único por empresa (índice parcial)', () => {
  it('recusa CPF ou CNPJ repetido entre clientes ativos, identificando o modelo', async () => {
    await prisma.customer.create({ data: company() });
    await expect(prisma.customer.create({ data: company() })).rejects.toSatisfy((e) =>
      isUniqueViolation(e, 'Customer'),
    );
    await prisma.customer.create({ data: customer() });
    const error = await prisma.customer.create({ data: customer() }).catch((e: unknown) => e);
    expect(isUniqueViolation(error, 'Customer')).toBe(true);
    expect(isUniqueViolation(error, 'CustomerAddress')).toBe(false);
  });

  it('aceita o CPF de um cliente excluído logicamente', async () => {
    const first = await prisma.customer.create({ data: customer() });
    await prisma.customer.update({ where: { id: first.id }, data: { deletedAt: new Date() } });
    await expect(prisma.customer.create({ data: customer() })).resolves.toBeTruthy();
  });
});

describe('chaves estrangeiras das taxas', () => {
  it('recusa bandeira apontando para provedor de outra empresa', async () => {
    const other = await createUserAndOrganization(prisma);
    const foreign = await prisma.taxProvider.create({
      data: { organizationId: other.organization.id, name: 'P' },
    });
    const error = await prisma.taxBrand
      .create({
        data: {
          organizationId,
          providerId: foreign.id,
          name: 'B',
          channel: 'C',
          rates: [{ installments: 1, ratePercent: '1.00' }],
        },
      })
      .catch((e: unknown) => e);
    expect(isForeignKeyViolation(error)).toBe(true);
  });

  it('impede excluir provedor com bandeiras, mas exclui a empresa em cascata', async () => {
    const provider = await prisma.taxProvider.create({ data: { organizationId, name: 'P' } });
    await prisma.taxBrand.create({
      data: {
        organizationId,
        providerId: provider.id,
        name: 'B',
        channel: 'C',
        rates: [{ installments: 1, ratePercent: '1.00' }],
      },
    });
    const error = await prisma.taxProvider
      .delete({ where: { id: provider.id } })
      .catch((e: unknown) => e);
    expect(isForeignKeyViolation(error)).toBe(true);

    await prisma.organization.delete({ where: { id: organizationId } });
    await expect(prisma.taxBrand.count()).resolves.toBe(0);
    await expect(prisma.taxProvider.count()).resolves.toBe(0);
  });
});
