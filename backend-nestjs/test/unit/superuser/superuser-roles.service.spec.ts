import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SuperuserRolesService } from '../../../src/modules/superuser/superuser-roles.service.js';
import type { SuperuserEmailsService } from '../../../src/modules/superuser/superuser-emails.service.js';
import type { SuperuserRepository } from '../../../src/modules/superuser/superuser.repository.js';

const ana = { id: 'ana', name: 'Ana', email: 'ana@example.com', emailVerified: true, role: 'user' };
const bia = {
  id: 'bia',
  name: 'Bia',
  email: 'bia@example.com',
  emailVerified: true,
  role: 'superuser',
};
const actor = { kind: 'superuser' as const, userId: 'bia', email: 'bia@example.com' };

describe('SuperuserRolesService', () => {
  const repository = {
    findUserByEmail: vi.fn(),
    findUserById: vi.fn(),
    setRole: vi.fn(),
    listActiveSuperusers: vi.fn(),
    listSuperusers: vi.fn(),
  };
  const emails = { superuserChanged: vi.fn() };
  const service = new SuperuserRolesService(
    repository as unknown as SuperuserRepository,
    emails as unknown as SuperuserEmailsService,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    repository.listActiveSuperusers.mockResolvedValue([{ name: 'Bia', email: bia.email }]);
    emails.superuserChanged.mockResolvedValue(undefined);
  });

  it('concede a conta confirmada, registra o autor e avisa os superusuários', async () => {
    repository.findUserByEmail.mockResolvedValue(ana);
    repository.setRole.mockResolvedValue('ok');
    await expect(service.grant(' ANA@example.com ', actor)).resolves.toBe('granted');
    expect(repository.findUserByEmail).toHaveBeenCalledWith('ana@example.com');
    expect(repository.setRole).toHaveBeenCalledWith('ana', 'superuser', {
      actor: 'bia@example.com',
      action: 'superuser.grant',
    });
    expect(emails.superuserChanged).toHaveBeenCalledWith(
      [{ name: 'Bia', email: bia.email }],
      ana,
      true,
      'bia@example.com',
    );
  });

  it('recusa conta inexistente ou não confirmada, exceto o usuário inicial no seed', async () => {
    repository.findUserByEmail.mockResolvedValueOnce(undefined);
    await expect(service.grant('x@example.com', actor)).rejects.toMatchObject({
      response: { code: 'USER_NOT_FOUND' },
    });
    repository.findUserByEmail.mockResolvedValue({ ...ana, emailVerified: false });
    await expect(service.grant(ana.email, { kind: 'cli' })).rejects.toMatchObject({
      response: { code: 'USER_NOT_VERIFIED' },
    });
    expect(repository.setRole).not.toHaveBeenCalled();
    repository.setRole.mockResolvedValue('ok');
    await expect(service.grant(ana.email, { kind: 'seed' })).resolves.toBe('granted');
    expect(repository.setRole).toHaveBeenCalledWith('ana', 'superuser', {
      actor: 'seed',
      action: 'superuser.grant',
    });
  });

  it('não avisa ninguém quando a concessão não muda nada', async () => {
    repository.findUserByEmail.mockResolvedValue(bia);
    repository.setRole.mockResolvedValue('unchanged');
    await expect(service.grant(bia.email, { kind: 'seed' })).resolves.toBe('unchanged');
    expect(emails.superuserChanged).not.toHaveBeenCalled();
  });

  it('impede revogar a si mesmo pela tela', async () => {
    repository.findUserById.mockResolvedValue(bia);
    await expect(service.revokeById('bia', actor)).rejects.toMatchObject({
      response: { code: 'SUPERUSER_SELF_REVOKE' },
    });
    expect(repository.setRole).not.toHaveBeenCalled();
  });

  it('recusa revogar o último superusuário, inclusive pela linha de comando', async () => {
    repository.findUserByEmail.mockResolvedValue(bia);
    repository.setRole.mockResolvedValue('last-superuser');
    await expect(service.revokeByEmail(bia.email, { kind: 'cli' })).rejects.toMatchObject({
      response: { code: 'LAST_SUPERUSER' },
    });
    expect(emails.superuserChanged).not.toHaveBeenCalled();
  });

  it('avisa também quem foi rebaixado, lendo os destinatários antes da revogação', async () => {
    const carla = { ...bia, id: 'carla', name: 'Carla', email: 'carla@example.com' };
    repository.findUserById.mockResolvedValue(carla);
    repository.listActiveSuperusers.mockResolvedValue([
      { name: 'Bia', email: bia.email },
      { name: 'Carla', email: carla.email },
    ]);
    repository.setRole.mockResolvedValue('ok');
    await expect(service.revokeById('carla', actor)).resolves.toBe('revoked');
    expect(repository.listActiveSuperusers.mock.invocationCallOrder[0]).toBeLessThan(
      repository.setRole.mock.invocationCallOrder[0]!,
    );
    expect(emails.superuserChanged).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ email: carla.email })]),
      carla,
      false,
      'bia@example.com',
    );
  });

  it('lista superusuários com a última concessão ou sem registro', async () => {
    const grantedAt = new Date('2026-12-01T12:00:00.000Z');
    repository.listSuperusers.mockResolvedValue({
      superusers: [
        { id: 'bia', name: 'Bia', email: bia.email, emailVerified: true },
        { id: 'dan', name: 'Dan', email: 'dan@example.com', emailVerified: false },
      ],
      grants: [{ targetUserId: 'bia', actor: 'cli', createdAt: grantedAt }],
    });
    await expect(service.list()).resolves.toEqual([
      expect.objectContaining({ id: 'bia', grantedAt: grantedAt.toISOString(), grantedBy: 'cli' }),
      expect.objectContaining({ id: 'dan', grantedAt: null, grantedBy: null }),
    ]);
  });
});
