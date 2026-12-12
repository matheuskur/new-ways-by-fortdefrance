import { beforeEach, describe, expect, it } from 'vitest';
import { CardFeesRepository } from '../../../src/modules/card-fees/card-fees.repository.js';
import type { BrandInput } from '../../../src/modules/card-fees/dto/card-fees.dto.js';
import { prismaError } from '../../prisma-error.js';
import { createPrismaMock } from '../prisma-mock.js';

const org = 'org-1';
const providerId = '019a1234-5678-7000-8000-123456789def';
const brandId = '019a1234-5678-7000-8000-123456789abc';
const rates = Array.from({ length: 18 }, (_, index) => ({
  installments: index + 1,
  ratePercent: '3.94',
}));
const brandInput: BrandInput = {
  providerId,
  name: 'Visa / Mastercard',
  channel: 'Presencial',
  displayOrder: 10,
  logo: null,
  rates,
};

describe('CardFeesRepository', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let repository: CardFeesRepository;

  beforeEach(() => {
    mock = createPrismaMock();
    repository = new CardFeesRepository(mock.service);
  });

  it('grava a bandeira com as 18 taxas em JSON, a empresa e a autoria', async () => {
    mock.prisma.taxBrand.create.mockResolvedValue({ id: brandId, ...brandInput });

    const brand = await repository.saveBrand(org, brandInput, 'u1');

    expect(mock.prisma.taxBrand.create).toHaveBeenCalledWith({
      data: { ...brandInput, organizationId: org, createdBy: 'u1', updatedBy: 'u1' },
    });
    expect(brand?.rates).toEqual(rates);
  });

  it('confere o formato das taxas lidas do banco', async () => {
    mock.prisma.taxBrand.findMany.mockResolvedValue([{ id: brandId, rates: [{ parcelas: 1 }] }]);
    await expect(repository.listBrands(org)).rejects.toThrow();
  });

  it('inclui a empresa em toda leitura, escrita e exclusão', async () => {
    mock.prisma.taxBrand.findMany.mockResolvedValue([]);
    mock.prisma.taxProvider.findMany.mockResolvedValue([]);
    mock.prisma.taxProvider.update.mockRejectedValue(prismaError('P2025'));
    mock.prisma.taxBrand.update.mockRejectedValue(prismaError('P2025'));
    mock.prisma.taxProvider.delete.mockRejectedValue(prismaError('P2025'));
    mock.prisma.taxBrand.delete.mockRejectedValue(prismaError('P2025'));

    await repository.findAll(org);
    await repository.listProviders(org);
    await repository.listBrands(org);
    await repository.findProvider(org, providerId);
    await repository.hasProviderBrands(org, providerId);
    // De outra empresa: não encontrado, sem erro.
    await expect(
      repository.saveProvider(org, { name: 'X', logo: null }, 'u1', providerId),
    ).resolves.toBeNull();
    await expect(repository.saveBrand(org, brandInput, 'u1', brandId)).resolves.toBeNull();
    await expect(repository.removeProvider(org, providerId)).resolves.toBeNull();
    await expect(repository.removeBrand(org, brandId)).resolves.toBeNull();

    const calls = [
      ...mock.prisma.taxBrand.findMany.mock.calls,
      ...mock.prisma.taxProvider.findMany.mock.calls,
      ...mock.prisma.taxProvider.findFirst.mock.calls,
      ...mock.prisma.taxBrand.findFirst.mock.calls,
      ...mock.prisma.taxProvider.update.mock.calls,
      ...mock.prisma.taxBrand.update.mock.calls,
      ...mock.prisma.taxProvider.delete.mock.calls,
      ...mock.prisma.taxBrand.delete.mock.calls,
    ];
    expect(calls).toHaveLength(9);
    for (const [args] of calls) expect(args.where.organizationId).toBe(org);
  });

  describe('reordenação', () => {
    const brands = [{ id: 'b1' }, { id: 'b2' }];

    beforeEach(() => {
      mock.prisma.taxProvider.findFirst.mockResolvedValue({ id: providerId });
      mock.prisma.taxBrand.findMany.mockResolvedValue(brands);
    });

    it('grava as posições numa transação serializável, restrita à empresa', async () => {
      await expect(repository.reorderBrands(org, providerId, ['b2', 'b1'], 'u1')).resolves.toBe(
        'ok',
      );
      expect(mock.prisma.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ isolationLevel: 'Serializable' }),
      );
      expect(mock.prisma.taxBrand.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { organizationId: org, providerId } }),
      );
      expect(mock.prisma.taxBrand.update.mock.calls.map(([args]) => args)).toEqual([
        { where: { id: 'b2', organizationId: org }, data: { displayOrder: 0, updatedBy: 'u1' } },
        { where: { id: 'b1', organizationId: org }, data: { displayOrder: 1, updatedBy: 'u1' } },
      ]);
    });

    it('recusa listas incompletas ou com bandeiras de fora, sem gravar', async () => {
      await expect(repository.reorderBrands(org, providerId, ['b1'], 'u1')).resolves.toBe('stale');
      await expect(repository.reorderBrands(org, providerId, ['b1', 'x'], 'u1')).resolves.toBe(
        'stale',
      );
      expect(mock.prisma.taxBrand.update).not.toHaveBeenCalled();
    });

    it('informa provedor de outra empresa como inexistente', async () => {
      mock.prisma.taxProvider.findFirst.mockResolvedValue(null);
      await expect(repository.reorderBrands(org, providerId, ['b1', 'b2'], 'u1')).resolves.toBe(
        'not-found',
      );
      expect(mock.prisma.taxProvider.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: providerId, organizationId: org } }),
      );
    });
  });
});
