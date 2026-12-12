import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserImagesRepository } from '../../../src/modules/user-images/user-images.repository.js';
import { prismaError } from '../../prisma-error.js';
import { createPrismaMock } from '../prisma-mock.js';

const id = '019a1234-5678-7000-8000-123456789abc';
const image = {
  id,
  userId: 'user-test',
  importedKey: null,
  contentType: 'image/png',
  size: 100,
  status: 'ready',
  createdAt: new Date(Date.now() - 48 * 3600_000),
};
const key = `user-image/user-test/${id}`;

describe('UserImagesRepository: exclusão segura', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let repository: UserImagesRepository;
  const remove = vi.fn();

  beforeEach(() => {
    mock = createPrismaMock();
    repository = new UserImagesRepository(mock.service);
    remove.mockReset().mockResolvedValue(undefined);
    // O bloqueio é um UPDATE sem alteração que devolve a foto.
    mock.prisma.userImage.update.mockResolvedValue(image);
  });

  it('bloqueia a foto do usuário antes de verificar as referências', async () => {
    await repository.deleteUnreferenced('user-test', id, remove);
    expect(mock.prisma.userImage.update).toHaveBeenCalledWith({
      where: { id, userId: 'user-test' },
      data: { userId: 'user-test' },
    });
  });

  it('preserva qualquer imagem ainda referenciada por um usuário', async () => {
    mock.prisma.user.findFirst.mockResolvedValue({ id: 'other-user' });
    await expect(repository.deleteUnreferenced('user-test', id, remove)).resolves.toBe(false);
    expect(remove).not.toHaveBeenCalled();
    expect(mock.prisma.userImage.delete).not.toHaveBeenCalled();
    const [{ where }] = mock.prisma.user.findFirst.mock.calls[0]!;
    expect(where.OR).toEqual(
      expect.arrayContaining([{ image: key }, { image: { endsWith: `/user-images/${id}` } }]),
    );
  });

  it('remove o objeto e depois o registro quando nada o usa', async () => {
    await expect(repository.deleteUnreferenced('user-test', id, remove)).resolves.toBe(true);
    expect(remove).toHaveBeenCalledWith(key);
    expect(mock.prisma.userImage.delete).toHaveBeenCalledWith({ where: { id } });
    expect(remove.mock.invocationCallOrder[0]).toBeLessThan(
      mock.prisma.userImage.delete.mock.invocationCallOrder[0]!,
    );
  });

  it('mantém o objeto no S3 quando outra foto aponta para ele', async () => {
    mock.prisma.userImage.findFirst.mockResolvedValue({ id: 'other-image' });
    await expect(repository.deleteUnreferenced('user-test', id, remove)).resolves.toBe(true);
    expect(remove).not.toHaveBeenCalled();
    expect(mock.prisma.userImage.delete).toHaveBeenCalled();
  });

  it('mantém o registro para uma nova tentativa se a exclusão no S3 falhar', async () => {
    remove.mockRejectedValueOnce(new Error('Falha simulada'));
    await expect(repository.deleteUnreferenced('user-test', id, remove)).rejects.toThrow();
    expect(mock.prisma.userImage.delete).not.toHaveBeenCalled();
  });

  it('não apaga uploads recentes na varredura de órfãos', async () => {
    mock.prisma.userImage.update.mockResolvedValue({ ...image, createdAt: new Date() });
    await expect(
      repository.deleteUnreferenced('user-test', id, remove, new Date(Date.now() - 24 * 3600_000)),
    ).resolves.toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it('trata foto de outro usuário como inexistente', async () => {
    mock.prisma.userImage.update.mockRejectedValue(prismaError('P2025'));
    await expect(repository.deleteUnreferenced('user-test', id, remove)).resolves.toBe(false);
    const action = vi.fn(async () => 'ok');
    await repository.withImage('user-test', id, action);
    expect(action).toHaveBeenCalledWith(null);
  });

  it('limita leituras e a varredura ao usuário autenticado', async () => {
    mock.prisma.userImage.findMany.mockResolvedValue([]);
    await repository.findById('user-test', id);
    await repository.findCleanupCandidates('user-test', new Date());
    expect(mock.prisma.userImage.findFirst.mock.calls[0]![0].where).toEqual({
      id,
      userId: 'user-test',
    });
    expect(mock.prisma.userImage.findMany.mock.calls[0]![0].where.userId).toBe('user-test');
  });
});
