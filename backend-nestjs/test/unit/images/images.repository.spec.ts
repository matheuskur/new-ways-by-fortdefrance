import { beforeEach, describe, expect, it } from 'vitest';
import { ImagesRepository } from '../../../src/modules/images/images.repository.js';
import { prismaError } from '../../prisma-error.js';
import { createPrismaMock } from '../prisma-mock.js';

const image = {
  id: '019a1234-5678-7000-8000-123456789abc',
  organizationId: 'org',
  keyPrefix: 'logos',
  contentType: null,
  size: null,
  status: 'pending',
  createdAt: new Date(),
  createdBy: 'u1',
};

describe('ImagesRepository', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let repository: ImagesRepository;

  beforeEach(() => {
    mock = createPrismaMock();
    repository = new ImagesRepository(mock.service);
  });

  it('cria só com empresa, prefixo e autor; o id vem do Prisma e a chave é derivada dele', async () => {
    mock.prisma.image.create.mockResolvedValue(image);

    const created = await repository.create('org', 'logos' as never, 'u1');

    expect(mock.prisma.image.create).toHaveBeenCalledWith({
      data: { organizationId: 'org', keyPrefix: 'logos', createdBy: 'u1' },
    });
    expect(created.key).toBe(`images/org/logos/${image.id}`);
  });

  it('lê e confirma imagens só da empresa informada', async () => {
    mock.prisma.image.findFirst.mockResolvedValue(null);
    await expect(repository.findById('org', image.id)).resolves.toBeNull();
    expect(mock.prisma.image.findFirst).toHaveBeenCalledWith({
      where: { id: image.id, organizationId: 'org' },
    });

    mock.prisma.image.update.mockRejectedValue(prismaError('P2025'));
    await expect(
      repository.markReady('org', image.id, { contentType: 'image/png', size: 10 }),
    ).resolves.toBeNull();
    expect(mock.prisma.image.update).toHaveBeenCalledWith({
      where: { id: image.id, organizationId: 'org' },
      data: { status: 'ready', contentType: 'image/png', size: 10 },
    });
  });
});
