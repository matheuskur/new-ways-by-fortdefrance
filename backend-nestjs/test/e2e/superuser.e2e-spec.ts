import 'reflect-metadata';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import { currentActor } from '../../src/shared/authorship/actor-context.js';
import { SuperuserEmailsService } from '../../src/modules/superuser/superuser-emails.service.js';
import { SuperuserGuard } from '../../src/modules/superuser/superuser.guard.js';
import { SuperuserOrganizationsController } from '../../src/modules/superuser/superuser-organizations.controller.js';
import { SuperuserOrganizationsService } from '../../src/modules/superuser/superuser-organizations.service.js';
import { SuperuserRepository } from '../../src/modules/superuser/superuser.repository.js';
import { SuperuserRolesService } from '../../src/modules/superuser/superuser-roles.service.js';
import { SuperuserUsersController } from '../../src/modules/superuser/superuser-users.controller.js';
import { SuperuserUsersService } from '../../src/modules/superuser/superuser-users.service.js';
import { authSession } from '../fixtures/auth.js';

type User = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  deletedAt?: Date | null;
};
type Member = { id: string; organizationId: string; userId: string; role: string };

// Controllers, validação, guard e services reais; banco, sessão e e-mail simulados.
describe('Área do superusuário (HTTP)', () => {
  let app: INestApplication;
  const createdAt = new Date('2026-12-01T12:00:00.000Z');
  let users: User[];
  let organizations: {
    id: string;
    name: string;
    slug: string;
    email: string | null;
    address: string | null;
    createdAt: Date;
  }[];
  let members: Member[];
  const audit: { action: string }[] = [];
  const actors: (string | undefined)[] = [];
  const restricted = ({ role: _role, deletedAt: _deletedAt, ...user }: User) => user;
  const sessionsDeleted: string[] = [];
  const owners = (organizationId: string, exceptId: string) =>
    members.some(
      (row) => row.organizationId === organizationId && row.id !== exceptId && row.role === 'owner',
    );

  const repository = {
    insertAudit: vi.fn(async (entry: { action: string }) => void audit.push(entry)),
    listOrganizations: vi.fn(async () =>
      organizations.map((row) => ({
        ...row,
        memberCount: members.filter((member) => member.organizationId === row.id).length,
      })),
    ),
    findOrganization: vi.fn(async (id: string) => organizations.find((row) => row.id === id)),
    listMembers: vi.fn(async (organizationId: string) =>
      members
        .filter((row) => row.organizationId === organizationId)
        .map((row) => ({
          id: row.id,
          role: row.role,
          createdAt,
          user: restricted(users.find((user) => user.id === row.userId)!),
        })),
    ),
    updateOrganization: vi.fn(
      async (id: string, data: object, actorId: string, entry: { action: string }) => {
        const row = organizations.find((item) => item.id === id);
        if (row) {
          Object.assign(row, data, { updatedBy: actorId });
          audit.push(entry);
        }
        return row;
      },
    ),
    changeMemberRole: vi.fn(
      async (
        organizationId: string,
        memberId: string,
        role: string,
        actorId: string,
        entry: { action: string },
      ) => {
        const target = members.find(
          (row) => row.id === memberId && row.organizationId === organizationId,
        );
        if (!target) return { status: 'not-found' };
        if (target.role === 'owner' && role !== 'owner' && !owners(organizationId, memberId))
          return { status: 'last-owner' };
        const previousRole = target.role;
        target.role = role;
        actors.push(actorId);
        audit.push(entry);
        return { status: 'ok', member: target, previousRole };
      },
    ),
    removeMember: vi.fn(
      async (organizationId: string, memberId: string, entry: { action: string }) => {
        const target = members.find(
          (row) => row.id === memberId && row.organizationId === organizationId,
        );
        if (!target) return { status: 'not-found' };
        if (target.role === 'owner' && !owners(organizationId, memberId))
          return { status: 'last-owner' };
        members = members.filter((row) => row !== target);
        audit.push(entry);
        return { status: 'ok', member: target };
      },
    ),
    findUserByEmail: vi.fn(async (email: string) => users.find((user) => user.email === email)),
    findUserById: vi.fn(async (id: string) => users.find((user) => user.id === id)),
    listUsers: vi.fn(async (_search: string | undefined, status: string) => {
      const rows = users.filter((user) =>
        status === 'active' ? !user.deletedAt : status === 'deleted' ? !!user.deletedAt : true,
      );
      return {
        users: rows.map((user) => ({
          ...user,
          createdAt,
          deletedAt: user.deletedAt ?? null,
          members: [],
        })),
        total: rows.length,
      };
    }),
    softDeleteUser: vi.fn(async (userId: string, actorId: string, entry: { actor: string }) => {
      const target = users.find((user) => user.id === userId);
      if (!target) return { status: 'not-found' };
      if (target.deletedAt) return { status: 'already-deleted' };
      const ownedAlone = members.filter(
        (row) =>
          row.userId === userId && row.role === 'owner' && !owners(row.organizationId, row.id),
      );
      if (ownedAlone.length)
        return {
          status: 'sole-owner',
          organizations: ownedAlone.map(
            (row) => organizations.find((item) => item.id === row.organizationId)!.name,
          ),
        };
      const wasSuperuser = target.role === 'superuser';
      if (
        wasSuperuser &&
        !users.some((user) => user.id !== userId && user.role === 'superuser' && !user.deletedAt)
      )
        return { status: 'last-superuser' };
      target.deletedAt = new Date();
      if (wasSuperuser) target.role = 'user';
      actors.push(actorId);
      audit.push({ ...entry, action: 'userDelete' });
      return { status: 'ok', wasSuperuser };
    }),
    restoreUser: vi.fn(async (userId: string, entry: { actor: string }) => {
      const target = users.find((user) => user.id === userId);
      if (!target) return 'not-found';
      if (!target.deletedAt) return 'not-deleted';
      target.deletedAt = null;
      audit.push({ ...entry, action: 'userRestore' });
      return 'ok';
    }),
    deleteSessions: vi.fn(async (userId: string) => void sessionsDeleted.push(userId)),
    listSuperusers: vi.fn(async () => ({
      superusers: users.filter((user) => user.role === 'superuser').map(restricted),
      grants: [],
    })),
    listActiveSuperusers: vi.fn(async () =>
      users.filter((user) => user.role === 'superuser' && user.emailVerified),
    ),
    setRole: vi.fn(async (userId: string, role: string, entry: { action: string }) => {
      const target = users.find((user) => user.id === userId);
      if (!target) return 'not-found';
      if (target.role === role) return 'unchanged';
      if (
        role !== 'superuser' &&
        !users.some((user) => user.id !== userId && user.role === 'superuser')
      )
        return 'last-superuser';
      target.role = role;
      audit.push(entry);
      return 'ok';
    }),
  };
  const api = {
    createOrganization: vi.fn(
      async ({ body }: { body: { name: string; slug: string; userId: string } }) => {
        // O serviço envolve a ação de sistema no contexto do superusuário.
        actors.push(currentActor());
        const id = `org-${organizations.length + 1}`;
        organizations.push({
          id,
          name: body.name,
          slug: body.slug,
          email: null,
          address: null,
          createdAt,
        });
        members.push({ id: `m-${id}`, organizationId: id, userId: body.userId, role: 'owner' });
        return { id };
      },
    ),
    addMember: vi.fn(
      async ({ body }: { body: { userId: string; organizationId: string; role: string } }) => {
        actors.push(currentActor());
        members.push({ id: `m-${members.length + 10}`, ...body });
        return {};
      },
    ),
  };
  const emails = {
    memberAdded: vi.fn(async () => {}),
    memberRemoved: vi.fn(async () => {}),
    memberRoleChanged: vi.fn(async () => {}),
    superuserChanged: vi.fn(async () => {}),
    accountDeleted: vi.fn(async () => {}),
    accountRestored: vi.fn(async () => {}),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SuperuserOrganizationsController, SuperuserUsersController],
      providers: [
        SuperuserGuard,
        SuperuserOrganizationsService,
        SuperuserUsersService,
        SuperuserRolesService,
        { provide: SuperuserRepository, useValue: repository },
        { provide: SuperuserEmailsService, useValue: emails },
        {
          provide: AuthService,
          useValue: {
            auth: { api },
            // A sessão vem do "banco" a cada requisição, como no Better Auth sem cache.
            getSession: async (headers: Record<string, string | undefined>) => {
              const user = users.find((item) => item.id === headers['x-test-user']);
              return user ? { ...authSession, user: { ...authSession.user, ...user } } : null;
            },
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  beforeEach(() => {
    users = [
      {
        id: 'root',
        name: 'Root',
        email: 'root@example.com',
        emailVerified: true,
        role: 'superuser',
      },
      { id: 'ana', name: 'Ana', email: 'ana@example.com', emailVerified: true, role: 'user' },
      {
        id: 'pending',
        name: 'Pendente',
        email: 'pending@example.com',
        emailVerified: false,
        role: 'superuser',
      },
      { id: 'new', name: 'Novo', email: 'new@example.com', emailVerified: false, role: 'user' },
    ];
    organizations = [];
    members = [];
    audit.length = 0;
    actors.length = 0;
    sessionsDeleted.length = 0;
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  const as = (userId?: string) => {
    const agent = request(app.getHttpServer());
    const wrap = (test: request.Test) => (userId ? test.set('x-test-user', userId) : test);
    return {
      get: (url: string) => wrap(agent.get(url)),
      post: (url: string) => wrap(agent.post(url)),
      patch: (url: string) => wrap(agent.patch(url)),
      put: (url: string) => wrap(agent.put(url)),
      delete: (url: string) => wrap(agent.delete(url)),
    };
  };
  const routes: [method: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string][] = [
    ['get', '/superuser/organizations'],
    ['get', '/superuser/organizations/org-1'],
    ['post', '/superuser/organizations'],
    ['patch', '/superuser/organizations/org-1'],
    ['post', '/superuser/organizations/org-1/members'],
    ['patch', '/superuser/organizations/org-1/members/m-1'],
    ['delete', '/superuser/organizations/org-1/members/m-1'],
    ['get', '/superuser/users'],
    ['get', '/superuser/superusers'],
    ['put', '/superuser/superusers'],
    ['delete', '/superuser/superusers/ana'],
    ['delete', '/superuser/users/new'],
    ['post', '/superuser/users/new/restore'],
  ];

  it('responde 401 sem sessão e 403 para usuário comum ou superusuário sem e-mail confirmado', async () => {
    for (const [method, url] of routes) {
      await as()[method](url).expect(401);
      await as('ana')[method](url).expect(403);
      await as('pending')[method](url).expect(403);
    }
    expect(repository.insertAudit).not.toHaveBeenCalled();
    expect(repository.setRole).not.toHaveBeenCalled();
    expect(repository.softDeleteUser).not.toHaveBeenCalled();
    expect(repository.restoreUser).not.toHaveBeenCalled();
  });

  it('cria, edita, atribui, altera cargo e remove membros com auditoria', async () => {
    await as('root')
      .post('/superuser/organizations')
      .send({
        name: 'Filial',
        slug: 'Filial Sul',
        ownerEmail: 'ana@example.com',
        email: null,
        address: null,
      })
      .expect(400);
    await as('root')
      .post('/superuser/organizations')
      .send({
        name: 'Filial',
        slug: 'filial',
        ownerEmail: 'new@example.com',
        email: null,
        address: null,
      })
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('USER_NOT_VERIFIED'));

    const created = await as('root')
      .post('/superuser/organizations')
      .send({
        name: 'Filial',
        slug: 'filial',
        ownerEmail: 'ANA@example.com',
        email: null,
        address: null,
      })
      .expect(201);
    expect(created.headers['cache-control']).toBe('private, no-store');
    expect(created.body).toMatchObject({
      id: 'org-1',
      members: [
        { role: 'owner', user: { id: 'ana', email: 'ana@example.com', emailVerified: true } },
      ],
    });
    // Somente os campos permitidos de usuário.
    expect(Object.keys(created.body.members[0].user).sort()).toEqual([
      'email',
      'emailVerified',
      'id',
      'name',
    ]);

    await as('root').patch('/superuser/organizations/org-1').send({ slug: 'outro' }).expect(400);
    await as('root')
      .patch('/superuser/organizations/org-1')
      .send({ address: 'Rua 1' })
      .expect(200)
      .expect(({ body }) => expect(body.address).toBe('Rua 1'));

    await as('root')
      .post('/superuser/organizations/org-1/members')
      .send({ email: 'new@example.com', role: 'member' })
      .expect(400);
    await as('root')
      .post('/superuser/organizations/org-1/members')
      .send({ email: 'root@example.com', role: 'admin' })
      .expect(201);

    await as('root')
      .patch('/superuser/organizations/org-1/members/m-org-1')
      .send({ role: 'member' })
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('LAST_OWNER'));
    await as('root').delete('/superuser/organizations/org-1/members/m-org-1').expect(409);

    const rootMember = members.find((row) => row.userId === 'root')!;
    await as('root')
      .patch(`/superuser/organizations/org-1/members/${rootMember.id}`)
      .send({ role: 'owner' })
      .expect(200);
    await as('root').delete('/superuser/organizations/org-1/members/m-org-1').expect(204);
    // Criar, adicionar e alterar cargo registram o superusuário como autor.
    expect(actors).toEqual(['root', 'root', 'root']);
    expect(organizations.find((row) => row.id === 'org-1')).toMatchObject({ updatedBy: 'root' });
    expect(audit.map((entry) => entry.action)).toEqual([
      'organizationCreate',
      'organizationUpdate',
      'memberAdd',
      'memberRole',
      'memberRemove',
    ]);
    expect(emails.memberRemoved).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ana' }),
      'Filial',
    );
  });

  it('concede e revoga superusuário e lista quem tem o papel', async () => {
    await as('root').put('/superuser/superusers').send({ email: 'new@example.com' }).expect(400);
    await as('root').put('/superuser/superusers').send({ email: 'ana@example.com' }).expect(204);
    // A concessão vale na requisição seguinte.
    await as('ana').get('/superuser/superusers').expect(200);
    expect(emails.superuserChanged).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ email: 'root@example.com' })]),
      expect.objectContaining({ id: 'ana' }),
      true,
      'root@example.com',
    );

    await as('root')
      .delete('/superuser/superusers/root')
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('SUPERUSER_SELF_REVOKE'));
    await as('root').delete('/superuser/superusers/ana').expect(204);
    await as('ana').get('/superuser/superusers').expect(403);

    const list = await as('root').get('/superuser/superusers').expect(200);
    expect(list.body.map((row: { id: string }) => row.id)).toEqual(['root', 'pending']);
  });

  it('exclui e restaura contas com as recusas previstas e filtra por situação', async () => {
    await as('root')
      .delete('/superuser/users/root')
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('SELF_DELETE'));

    organizations.push({
      id: 'org-1',
      name: 'Filial',
      slug: 'filial',
      email: null,
      address: null,
      createdAt,
    });
    members.push({ id: 'm-1', organizationId: 'org-1', userId: 'ana', role: 'owner' });
    await as('root')
      .delete('/superuser/users/ana')
      .expect(409)
      .expect(({ body }) => {
        expect(body.code).toBe('LAST_OWNER');
        expect(body.message).toContain('Filial');
      });
    members.length = 0;

    await as('root').delete('/superuser/users/ana').expect(204);
    expect(actors).toEqual(['root']);
    expect(sessionsDeleted).toEqual(['ana']);
    expect(emails.accountDeleted).toHaveBeenCalledWith(expect.objectContaining({ id: 'ana' }));
    await as('root')
      .delete('/superuser/users/ana')
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('USER_ALREADY_DELETED'));
    // Conta excluída não é promovida nem vinculada.
    await as('root')
      .put('/superuser/superusers')
      .send({ email: 'ana@example.com' })
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('USER_DELETED'));

    const deleted = await as('root').get('/superuser/users?status=deleted').expect(200);
    expect(deleted.body.users).toEqual([
      expect.objectContaining({ id: 'ana', deletedAt: expect.any(String) }),
    ]);
    const active = await as('root').get('/superuser/users?status=active').expect(200);
    expect(active.body.users.map((row: { id: string }) => row.id)).not.toContain('ana');
    await as('root').get('/superuser/users?status=outro').expect(400);

    await as('root').post('/superuser/users/ana/restore').expect(204);
    expect(emails.accountRestored).toHaveBeenCalledWith(expect.objectContaining({ id: 'ana' }));
    await as('root')
      .post('/superuser/users/ana/restore')
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('USER_NOT_DELETED'));
    expect(audit.map((entry) => entry.action)).toEqual(['userDelete', 'userRestore']);
  });

  it('excluir superusuário revoga o papel, avisa os superusuários e não o devolve na restauração', async () => {
    // O último superusuário ativo é recusado no repositório (teste unitário): pela tela,
    // quem exclui é sempre outro superusuário ativo.
    users.find((user) => user.id === 'ana')!.role = 'superuser';
    await as('root').delete('/superuser/users/ana').expect(204);
    expect(users.find((user) => user.id === 'ana')).toMatchObject({ role: 'user' });
    expect(emails.superuserChanged).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ email: 'root@example.com' })]),
      expect.objectContaining({ id: 'ana' }),
      false,
      'root@example.com',
    );
    // Restaurada, volta como usuário comum.
    await as('root').post('/superuser/users/ana/restore').expect(204);
    await as('ana').get('/superuser/superusers').expect(403);
  });
});
