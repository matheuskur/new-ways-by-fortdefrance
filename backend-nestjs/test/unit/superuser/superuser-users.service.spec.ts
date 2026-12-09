import { describe, expect, it, vi } from 'vitest';
import { SuperuserUsersService } from '../../../src/modules/superuser/superuser-users.service.js';
import type { SuperuserEmailsService } from '../../../src/modules/superuser/superuser-emails.service.js';
import type { SuperuserRepository } from '../../../src/modules/superuser/superuser.repository.js';
import type { AuthSession } from '../../../src/modules/auth/auth.factory.js';

const session = {
  user: { id: 'root', email: 'root@example.com' },
} as unknown as AuthSession;
const ana = { id: 'ana', name: 'Ana', email: 'ana@example.com', role: 'user', deletedAt: null };

function setup() {
  const calls: string[] = [];
  const repository = {
    findUserById: vi.fn().mockResolvedValue(ana),
    listActiveSuperusers: vi.fn().mockResolvedValue([{ name: 'Root', email: 'root@example.com' }]),
    softDeleteUser: vi.fn(async () => {
      calls.push('softDeleteUser');
      return { status: 'ok', wasSuperuser: false };
    }),
    deleteSessions: vi.fn(async () => {
      calls.push('deleteSessions');
    }),
    restoreUser: vi.fn().mockResolvedValue('ok'),
  };
  const emails = {
    accountDeleted: vi.fn(async () => {}),
    accountRestored: vi.fn(async () => {}),
    superuserChanged: vi.fn(async () => {}),
  };
  const service = new SuperuserUsersService(
    repository as unknown as SuperuserRepository,
    emails as unknown as SuperuserEmailsService,
  );
  return { calls, repository, emails, service };
}

describe('SuperuserUsersService (exclusão lógica)', () => {
  it('não permite excluir a própria conta', async () => {
    const { repository, service } = setup();
    await expect(service.softDelete('root', session)).rejects.toMatchObject({
      response: { code: 'SELF_DELETE' },
    });
    expect(repository.softDeleteUser).not.toHaveBeenCalled();
  });

  it('encerra as sessões só depois de gravar a exclusão e avisa a pessoa', async () => {
    const { calls, repository, emails, service } = setup();
    await service.softDelete('ana', session);
    expect(repository.softDeleteUser).toHaveBeenCalledWith('ana', 'root', {
      actor: 'root@example.com',
    });
    expect(calls).toEqual(['softDeleteUser', 'deleteSessions']);
    expect(emails.accountDeleted).toHaveBeenCalledWith(ana);
    expect(emails.superuserChanged).not.toHaveBeenCalled();
  });

  it('avisa todos os superusuários quando a conta excluída era de superusuário', async () => {
    const { repository, emails, service } = setup();
    repository.findUserById.mockResolvedValue({ ...ana, role: 'superuser' });
    repository.softDeleteUser.mockResolvedValue({ status: 'ok', wasSuperuser: true });
    await service.softDelete('ana', session);
    expect(emails.superuserChanged).toHaveBeenCalledWith(
      [{ name: 'Root', email: 'root@example.com' }],
      expect.objectContaining({ id: 'ana' }),
      false,
      'root@example.com',
    );
  });

  it('traduz as recusas sem encerrar sessões', async () => {
    const { repository, service } = setup();
    for (const [result, code] of [
      [{ status: 'sole-owner', organizations: ['Filial'] }, 'LAST_OWNER'],
      [{ status: 'last-superuser' }, 'LAST_SUPERUSER'],
      [{ status: 'already-deleted' }, 'USER_ALREADY_DELETED'],
      [{ status: 'not-found' }, 'USER_NOT_FOUND'],
    ] as const) {
      repository.softDeleteUser.mockResolvedValueOnce(result as never);
      await expect(service.softDelete('ana', session)).rejects.toMatchObject({
        response: { code },
      });
    }
    expect(repository.deleteSessions).not.toHaveBeenCalled();
  });

  it('restaura e avisa a pessoa; recusa conta que não está excluída', async () => {
    const { repository, emails, service } = setup();
    await service.restore('ana', session);
    expect(repository.restoreUser).toHaveBeenCalledWith('ana', { actor: 'root@example.com' });
    expect(emails.accountRestored).toHaveBeenCalledWith(ana);
    repository.restoreUser.mockResolvedValueOnce('not-deleted');
    await expect(service.restore('ana', session)).rejects.toMatchObject({
      response: { code: 'USER_NOT_DELETED' },
    });
  });
});
