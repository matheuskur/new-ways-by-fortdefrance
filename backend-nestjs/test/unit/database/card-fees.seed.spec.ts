import { beforeEach, describe, expect, it } from 'vitest';
import { seedCardFees } from '../../../src/shared/database/seeds/card-fees.seed.js';
import {
  initialTaxBrands,
  initialTaxProvider,
} from '../../../src/shared/database/seeds/card-fees.data.js';
import { createPrismaMock } from '../prisma-mock.js';

describe('seedCardFees', () => {
  let mock: ReturnType<typeof createPrismaMock>;

  beforeEach(() => {
    mock = createPrismaMock();
    mock.prisma.taxProvider.upsert.mockResolvedValue({ id: 'provider-id', logo: 'svg' });
    mock.prisma.taxBrand.findMany.mockResolvedValue([]);
  });

  it('usa somente o ícone SVG da InfinitePay, sem o texto do logotipo', () => {
    const logo = initialTaxProvider.logo;
    expect(logo).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 210 210">.*<\/svg>$/,
    );
    expect(logo.match(/<path /g)).toHaveLength(2);
    expect(logo).not.toMatch(/fill="black"|<script|clip-path=|\son\w+=/i);
  });

  it('preserva as três bandeiras e as 36 taxas exatas do projeto de origem', () => {
    expect(initialTaxBrands.map(({ name, channel, rates }) => ({ name, channel, rates }))).toEqual([
      {
        name: 'Visa / Mastercard',
        channel: 'Presencial',
        rates: [
          '0.00',
          '3.94',
          '4.46',
          '4.98',
          '5.49',
          '5.99',
          '6.51',
          '6.99',
          '7.51',
          '7.99',
          '8.49',
          '8.99',
        ],
      },
      {
        name: 'Elo / American Express',
        channel: 'Presencial',
        rates: [
          '0.00',
          '5.81',
          '6.32',
          '6.83',
          '7.33',
          '7.83',
          '8.34',
          '8.83',
          '9.32',
          '9.81',
          '10.29',
          '10.77',
        ],
      },
      {
        name: 'Visa / Mastercard / Elo / American Express',
        channel: 'Link de pagamento',
        rates: [
          '0.00',
          '6.09',
          '7.01',
          '7.91',
          '8.80',
          '9.67',
          '12.59',
          '13.42',
          '14.25',
          '15.06',
          '15.87',
          '16.66',
        ],
      },
    ]);
    for (const group of initialTaxBrands) expect(group.logo).toMatch(/^<svg.*<\/svg>$/);
  });

  it('cria o provedor e as três bandeiras com as 12 parcelas em JSON, numa transação serializável', async () => {
    await expect(seedCardFees(mock.service, 'org-id')).resolves.toBe(3);
    expect(mock.prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'Serializable' }),
    );
    expect(mock.prisma.taxProvider.upsert).toHaveBeenCalledWith({
      where: { organizationId_name: { organizationId: 'org-id', name: 'InfinitePay' } },
      create: { ...initialTaxProvider, organizationId: 'org-id' },
      update: {},
      select: { id: true, logo: true },
    });
    const { data } = mock.prisma.taxBrand.createMany.mock.calls[0]![0];
    expect(data).toHaveLength(3);
    for (const brand of data) {
      expect(brand).toMatchObject({ organizationId: 'org-id', providerId: 'provider-id' });
      expect(brand.rates.map((rate: { installments: number }) => rate.installments)).toEqual(
        Array.from({ length: 12 }, (_, index) => index + 1),
      );
    }
  });

  it('completa o logo do provedor existente sem substituir um logo já cadastrado', async () => {
    await seedCardFees(mock.service, 'org-id');
    expect(mock.prisma.taxProvider.update).not.toHaveBeenCalled();

    mock.prisma.taxProvider.upsert.mockResolvedValue({ id: 'provider-id', logo: null });
    await seedCardFees(mock.service, 'org-id');
    expect(mock.prisma.taxProvider.update).toHaveBeenCalledWith({
      where: { id: 'provider-id' },
      data: { logo: initialTaxProvider.logo },
    });
  });

  it('reconhece bandeiras existentes pelo nome sem sobrescrevê-las nem duplicá-las', async () => {
    mock.prisma.taxBrand.findMany.mockResolvedValue(initialTaxBrands.map(({ name }) => ({ name })));
    await expect(seedCardFees(mock.service, 'org-id')).resolves.toBe(0);
    expect(mock.prisma.taxBrand.createMany).not.toHaveBeenCalled();
    expect(mock.prisma.taxBrand.update).not.toHaveBeenCalled();
  });

  it('cria somente as bandeiras iniciais ausentes, mesmo após renomear outra', async () => {
    mock.prisma.taxBrand.findMany.mockResolvedValue([
      { name: initialTaxBrands[0]!.name },
      { name: 'Renomeada pelo usuário' },
    ]);
    await expect(seedCardFees(mock.service, 'org-id')).resolves.toBe(2);
    const { data } = mock.prisma.taxBrand.createMany.mock.calls[0]![0];
    expect(data.map((brand: { name: string }) => brand.name)).toEqual(
      initialTaxBrands.slice(1).map((brand) => brand.name),
    );
  });
});
