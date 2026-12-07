import { APIError } from 'better-auth/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../../../src/modules/auth/auth.service.js';
import { SuperuserOrganizationsService } from '../../../src/modules/superuser/superuser-organizations.service.js';
import type { SuperuserEmailsService } from '../../../src/modules/superuser/superuser-emails.service.js';
import type { SuperuserRepository } from '../../../src/modules/superuser/superuser.repository.js';
import { authSession } from '../../fixtures/auth.js';

const session = {
  ...authSession,
  user: { ...authSession.user, email: 'root@example.com', role: 'superuser', emailVerified: true },
};
const createdAt = new Date('2026-12-01T12:00:00.000Z');
const company = {
  id: 'org-1',
  name: 'Matriz',
  slug: 'matriz',
  email: null,
  address: null,
  createdAt,
};
const ana = { id: 'ana', name: 'Ana', email: 'ana@example.com', emailVerified: true, role: 'user' };

describe('SuperuserOrganizationsService', () => {
  const repository = {
    findOrganization: vi.fn(),
    listMembers: vi.fn(),
    findUserByEmail: vi.fn(),
    findUserById: vi.fn(),
    insertAudit: vi.fn(),
    updateOrganization: vi.fn(),
    changeMemberRole: vi.fn(),
    removeMember: vi.fn(),
  };
  const api = { createOrganization: vi.fn(), addMember: vi.fn() };
  const emails = {
    memberAdded: vi.fn(),
    memberRemoved: vi.fn(),
    memberRoleChanged: vi.fn(),
  };
  const service = new SuperuserOrganizationsService(
    repository as unknown as SuperuserRepository,
    { auth: { api } } as unknown as AuthService,
    emails as unknown as SuperuserEmailsService,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    repository.findOrganization.mockResolvedValue(company);
    repository.listMembers.mockResolvedValue([]);
    repository.findUserByEmail.mockResolvedValue(ana);
    repository.findUserById.mockResolvedValue(ana);
    for (const send of Object.values(emails)) send.mockResolvedValue(undefined);
  });

  it('cria a empresa por ação de sistema, sem sessão, com o dono confirmado', async () => {
    api.createOrganization.mockResolvedValue({ id: 'org-1' });
    const detail = await service.create(
      { name: 'Matriz', slug: 'matriz', email: null, address: 'Rua 1', ownerEmail: ana.email },
      session,
    );
    expect(api.createOrganization).toHaveBeenCalledWith({
      body: { name: 'Matriz', slug: 'matriz', address: 'Rua 1', email: undefined, userId: 'ana' },
    });
    expect(repository.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'root@example.com',
        action: 'organization.create',
        organizationId: 'org-1',
      }),
    );
    expect(emails.memberAdded).toHaveBeenCalledWith(ana, 'Matriz', 'owner');
    expect(detail).toMatchObject({ id: 'org-1', createdAt: createdAt.toISOString(), members: [] });
  });

  it('recusa dono sem e-mail confirmado e código já usado', async () => {
    repository.findUserByEmail.mockResolvedValueOnce({ ...ana, emailVerified: false });
    const input = { name: 'X', slug: 'matriz', email: null, address: null, ownerEmail: ana.email };
    await expect(service.create(input, session)).rejects.toMatchObject({
      response: { code: 'USER_NOT_VERIFIED' },
    });
    expect(api.createOrganization).not.toHaveBeenCalled();
    api.createOrganization.mockRejectedValue(
      new APIError('BAD_REQUEST', { code: 'ORGANIZATION_ALREADY_EXISTS', message: 'x' }),
    );
    await expect(service.create(input, session)).rejects.toMatchObject({
      response: { code: 'ORGANIZATION_SLUG_TAKEN' },
    });
  });

  it('adiciona somente conta confirmada e traduz membro duplicado', async () => {
    repository.findUserByEmail.mockResolvedValueOnce({ ...ana, emailVerified: false });
    await expect(
      service.addMember('org-1', { email: ana.email, role: 'member' }, session),
    ).rejects.toMatchObject({ response: { code: 'USER_NOT_VERIFIED' } });
    expect(api.addMember).not.toHaveBeenCalled();

    api.addMember.mockResolvedValueOnce({});
    await service.addMember('org-1', { email: ana.email, role: 'admin' }, session);
    expect(api.addMember).toHaveBeenCalledWith({
      body: { userId: 'ana', organizationId: 'org-1', role: 'admin' },
    });
    expect(emails.memberAdded).toHaveBeenCalledWith(ana, 'Matriz', 'admin');

    api.addMember.mockRejectedValueOnce(
      new APIError('BAD_REQUEST', {
        code: 'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION',
        message: 'x',
      }),
    );
    await expect(
      service.addMember('org-1', { email: ana.email, role: 'member' }, session),
    ).rejects.toMatchObject({ response: { code: 'ALREADY_MEMBER' } });
  });

  it('não deixa a empresa sem proprietário ao alterar cargo ou remover', async () => {
    repository.changeMemberRole.mockResolvedValue({ status: 'last-owner' });
    await expect(service.changeMemberRole('org-1', 'm-1', 'admin', session)).rejects.toMatchObject({
      response: { code: 'LAST_OWNER' },
    });
    repository.removeMember.mockResolvedValue({ status: 'last-owner' });
    await expect(service.removeMember('org-1', 'm-1', session)).rejects.toMatchObject({
      response: { code: 'LAST_OWNER' },
    });
    expect(emails.memberRoleChanged).not.toHaveBeenCalled();
    expect(emails.memberRemoved).not.toHaveBeenCalled();
  });

  it('avisa o membro afetado depois de alterar cargo e remover', async () => {
    repository.changeMemberRole.mockResolvedValue({
      status: 'ok',
      member: { id: 'm-1', userId: 'ana', role: 'member' },
      previousRole: 'member',
    });
    await service.changeMemberRole('org-1', 'm-1', 'admin', session);
    expect(emails.memberRoleChanged).toHaveBeenCalledWith(ana, 'Matriz', 'member', 'admin');
    repository.removeMember.mockResolvedValue({
      status: 'ok',
      member: { id: 'm-1', userId: 'ana', role: 'admin' },
    });
    await service.removeMember('org-1', 'm-1', session);
    expect(emails.memberRemoved).toHaveBeenCalledWith(ana, 'Matriz');
  });

  it('responde 404 para empresa inexistente', async () => {
    repository.findOrganization.mockResolvedValue(undefined);
    await expect(service.detail('nope')).rejects.toMatchObject({
      response: { code: 'ORGANIZATION_NOT_FOUND' },
    });
  });
});
