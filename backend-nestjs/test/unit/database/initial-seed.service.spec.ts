import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Environment } from '../../../src/shared/config/env.js';
import { InitialSeedService } from '../../../src/shared/database/seeds/initial-seed.service.js';
import { createPrismaMock } from '../prisma-mock.js';

vi.mock('better-auth/crypto', () => ({
  hashPassword: vi.fn().mockResolvedValue('hashed-password'),
}));

const env = {
  INITIAL_USER_NAME: 'Admin',
  INITIAL_USER_EMAIL: 'ADMIN@example.com',
  INITIAL_USER_PASSWORD: 'example-password',
  INITIAL_ORGANIZATION_NAME: 'Fort de France - Matriz',
  INITIAL_ORGANIZATION_SLUG: 'fortdefrance-matriz',
};

describe('InitialSeedService', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let service: InitialSeedService;
  const memberCreates = () =>
    mock.prisma.member.create.mock.calls.map(([args]) => ({
      organizationId: args.data.organizationId,
      role: args.data.role,
    }));

  beforeEach(() => {
    mock = createPrismaMock();
    service = new InitialSeedService(new ConfigService<Environment, true>(env), mock.service);
    mock.prisma.user.create.mockResolvedValue({ id: 'user-id' });
    mock.prisma.organization.create.mockImplementation(async ({ data }) => ({
      id: `${data.slug}-id`,
    }));
  });

  it('cria usuário com credencial, matriz, outra empresa e os vínculos, numa transação serializável', async () => {
    await expect(service.run()).resolves.toBe(true);

    expect(mock.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mock.prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'Serializable' }),
    );
    const { data: user } = mock.prisma.user.create.mock.calls[0]![0];
    expect(user).toMatchObject({ name: 'Admin', email: 'admin@example.com' });
    expect(user.accounts.create).toMatchObject({
      accountId: user.id,
      providerId: 'credential',
      password: 'hashed-password',
    });
    expect(mock.prisma.organization.create.mock.calls.map(([args]) => args.data)).toEqual([
      expect.objectContaining({ name: 'Fort de France - Matriz', slug: 'fortdefrance-matriz' }),
      expect.objectContaining({ name: 'Outra Empresa', slug: 'outra-empresa' }),
    ]);
    expect(memberCreates()).toEqual([
      { organizationId: 'fortdefrance-matriz-id', role: 'owner' },
      { organizationId: 'outra-empresa-id', role: 'member' },
    ]);
  });

  it('preserva conta e empresas existentes e cria só os vínculos faltantes', async () => {
    mock.prisma.user.findUnique.mockResolvedValue({ id: 'user-id' });
    mock.prisma.organization.findUnique.mockImplementation(async ({ where }) => ({
      id: `${where.slug}-id`,
    }));

    await expect(service.run()).resolves.toBe(true);
    expect(mock.prisma.user.create).not.toHaveBeenCalled();
    expect(mock.prisma.organization.create).not.toHaveBeenCalled();
    expect(memberCreates()).toHaveLength(2);
  });

  it('não muda nada ao reexecutar com tudo cadastrado', async () => {
    mock.prisma.user.findUnique.mockResolvedValue({ id: 'user-id' });
    mock.prisma.organization.findUnique.mockImplementation(async ({ where }) => ({
      id: `${where.slug}-id`,
    }));
    mock.prisma.member.findFirst.mockImplementation(async ({ where }) => ({
      id: `${where.organizationId}-member`,
      role: where.organizationId === 'outra-empresa-id' ? 'member' : 'owner',
    }));

    await expect(service.run()).resolves.toBe(false);
    expect(mock.prisma.member.create).not.toHaveBeenCalled();
    expect(mock.prisma.member.update).not.toHaveBeenCalled();
  });

  it('acrescenta owner na matriz preservando outros papéis e corrige a outra empresa para member', async () => {
    mock.prisma.user.findUnique.mockResolvedValue({ id: 'user-id' });
    mock.prisma.organization.findUnique.mockImplementation(async ({ where }) => ({
      id: `${where.slug}-id`,
    }));
    mock.prisma.member.findFirst.mockImplementation(async ({ where }) => ({
      id: `${where.organizationId}-member`,
      role: where.organizationId === 'outra-empresa-id' ? 'owner' : 'admin',
    }));

    await expect(service.run()).resolves.toBe(true);
    expect(mock.prisma.member.update.mock.calls.map(([args]) => args)).toEqual([
      { where: { id: 'fortdefrance-matriz-id-member' }, data: { role: 'admin,owner' } },
      { where: { id: 'outra-empresa-id-member' }, data: { role: 'member' } },
    ]);
  });

  it('rejeita configuração incompleta antes de acessar o banco', async () => {
    const incomplete = new InitialSeedService(
      new ConfigService<Environment, true>({
        INITIAL_USER_NAME: 'Usuário Inicial',
        INITIAL_USER_EMAIL: 'initial@example.com',
        INITIAL_USER_PASSWORD: 'example-password',
      }),
      mock.service,
    );
    await expect(incomplete.run()).rejects.toThrow();
    expect(mock.prisma.$transaction).not.toHaveBeenCalled();
  });
});
