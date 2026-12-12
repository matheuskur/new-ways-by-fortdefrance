import { CardFeesRepository } from '../../src/modules/card-fees/card-fees.repository.js';
import { UserImagesRepository } from '../../src/modules/user-images/user-images.repository.js';
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import type { MemoryDB } from 'better-auth/adapters/memory';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import { runAsActor } from '../../src/shared/authorship/actor-context.js';
import { createAuthOptions } from '../../src/modules/auth/auth.options.js';
import type { AuthEmailSender } from '../../src/modules/auth/auth-emails.service.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';
import { OrganizationRepository } from '../../src/modules/organization/organization.repository.js';
import { ImagesRepository } from '../../src/modules/images/images.repository.js';
import { StorageService } from '../../src/shared/storage/storage.service.js';
import { setupDocumentation } from '../../src/shared/config/documentation.js';
import { setupHttp } from '../../src/shared/config/http.js';
import { validateEnv } from '../../src/shared/config/env.js';
import type { Environment } from '../../src/shared/config/env.js';

describe('API HTTP (persistência em memória e S3 simulado)', () => {
  let app: NestExpressApplication;
  let owner: ReturnType<typeof request.agent>;
  let outsider: ReturnType<typeof request.agent>;
  let organizationId: string;
  let foreignOrganizationId: string;
  let imageId: string;
  const store: MemoryDB = {
    user: [],
    session: [],
    account: [],
    verification: [],
    organization: [],
    member: [],
    invitation: [],
  };
  const records = new Map<string, Record<string, unknown>>();
  const repository = {
    create: vi.fn(async (userId: string) => {
      // Simula o UUIDv7 que o Prisma gera no create.
      const id = '019a1234-5678-7000-8000-123456789abc';
      const row = {
        id,
        userId,
        importedKey: null,
        createdAt: new Date(),
        key: `user-image/${userId}/${id}`,
        contentType: null,
        size: null,
        status: 'pending',
      };
      records.set(id, row);
      return row;
    }),
    findById: vi.fn(async (userId: string, id: string) => {
      const row = records.get(id);
      return row?.userId === userId ? row : undefined;
    }),
    markReady: vi.fn(
      async (userId: string, id: string, metadata: { contentType: string; size: number }) => {
        const row = records.get(id);
        if (row?.userId !== userId) return undefined;
        Object.assign(row, metadata, { status: 'ready' });
        return row;
      },
    ),
  };
  const storage = {
    presignUpload: vi.fn().mockResolvedValue('https://s3.example.com/upload'),
    head: vi.fn(),
    presignDownload: vi.fn().mockResolvedValue('https://s3.example.com/download'),
    uploadHeaders: { 'If-None-Match': '*' as const },
    expiresIn: 300,
  };

  const emails = {
    sendPasswordReset: vi.fn<AuthEmailSender['sendPasswordReset']>(async () => {}),
    sendEmailVerification: vi.fn<AuthEmailSender['sendEmailVerification']>(async () => {}),
    sendInvitation: vi.fn<AuthEmailSender['sendInvitation']>(async () => {}),
    sendMemberRoleChanged: vi.fn<AuthEmailSender['sendMemberRoleChanged']>(async () => {}),
  };
  const verificationToken = (email: string) => {
    const call = emails.sendEmailVerification.mock.calls.findLast(
      ([data]) => data.user.email === email,
    );
    if (!call) throw new Error(`Nenhum e-mail de verificação para ${email}.`);
    return new URL(call[0].url).searchParams.get('token')!;
  };
  // Cadastra e confirma o e-mail pelo link enviado, que inicia a sessão do agente.
  const signUpVerified = async (
    agent: ReturnType<typeof request.agent>,
    body: { name: string; email: string; password: string },
  ) => {
    const signup = await agent
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:3000')
      .send(body)
      .expect(200);
    await agent.get(`/api/auth/verify-email?token=${verificationToken(body.email)}`).expect(200);
    return signup;
  };

  let createAsSystem: (body: {
    name: string;
    slug: string;
    userId: string;
  }) => Promise<{ id: string }>;
  let addAsSystem: (body: {
    userId: string;
    organizationId: string;
    role: 'member' | 'admin' | 'owner';
  }) => Promise<unknown>;
  const userIdOf = (email: string) => store.user.find((entry) => entry.email === email)!.id;
  // A rota nativa de criação está fechada: empresas nascem por ação de sistema,
  // como faz a área do superusuário, com o usuário do agente como proprietário.
  const createOrganization = async (
    agent: ReturnType<typeof request.agent>,
    body: { name: string; slug: string },
  ) => {
    const session = await agent.get('/api/auth/get-session').expect(200);
    const userId: string = session.body.user.id;
    return createAsSystem({ ...body, userId });
  };

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:postgres@localhost:5432/test');
    vi.stubEnv('S3_REGION', 'us-east-1');
    vi.stubEnv('S3_BUCKET', 'test-images');
    vi.stubEnv('FRONTEND_URL', 'http://localhost:3000');
    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:5000');
    vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-with-at-least-32-characters');
    const config = new ConfigService<Environment, true>(
      validateEnv({
        DATABASE_URL: process.env.DATABASE_URL,
        S3_REGION: 'us-east-1',
        S3_BUCKET: 'test-images',
        BETTER_AUTH_URL: 'http://localhost:5000',
        BETTER_AUTH_SECRET: 'test-secret-with-at-least-32-characters',
      }),
    );
    // Executa os handlers reais do Better Auth; somente a persistência é substituída.
    const auth = betterAuth({
      ...createAuthOptions(config, emails),
      database: memoryAdapter(store),
      rateLimit: { enabled: false },
    });
    createAsSystem = (body) => auth.api.createOrganization({ body });
    addAsSystem = (body) => auth.api.addMember({ body });
    const { AppModule } = await import('../../src/app.module.js');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CardFeesRepository)
      .useValue({
        findAll: vi.fn().mockResolvedValue([
          {
            id: '019a1234-5678-7000-8000-123456789abc',
            provider: {
              id: '019a1234-5678-7000-8000-123456789def',
              name: 'InfinitePay',
              logo: null,
            },
            name: 'Visa / Mastercard',
            channel: 'Presencial',
            logo: null,
            rates: [{ installments: 2, ratePercent: '3.94' }],
          },
        ]),
      })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AuthService)
      .useValue({
        auth,
        getSession: AuthService.prototype.getSession.bind({ auth } as unknown as AuthService),
      })
      .overrideProvider(OrganizationRepository)
      .useValue({
        findAllForUser: async (userId: string) =>
          store.member
            .filter((membership) => membership.userId === userId)
            .flatMap((membership) => {
              const org = store.organization.find(
                (entry) => entry.id === membership.organizationId,
              );
              return org
                ? [{ id: org.id, name: org.name, slug: org.slug, role: membership.role }]
                : [];
            }),
        findMembership: async (orgId: string, userId: string) =>
          store.member.find(
            (member) => member.organizationId === orgId && member.userId === userId,
          ),
      })
      .overrideProvider(ImagesRepository)
      .useValue(repository)
      .overrideProvider(UserImagesRepository)
      .useValue({
        findById: repository.findById,
        create: repository.create,
        markReady: repository.markReady,
        findCleanupCandidates: vi.fn().mockResolvedValue([]),
        withImage: async (
          userId: string,
          id: string,
          action: (image: Record<string, unknown> | undefined) => Promise<unknown>,
        ) => {
          const row = records.get(id);
          return action(row?.userId === userId ? row : undefined);
        },
        deleteUnreferenced: vi.fn().mockResolvedValue(false),
      })
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    setupHttp(app);
    setupDocumentation(app);
    await app.init();
    owner = request.agent(app.getHttpServer());
    outsider = request.agent(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('serve aplicação e documentação incluindo Auth e Organization', async () => {
    await request(app.getHttpServer()).get('/docs').expect(200);
    await request(app.getHttpServer()).get('/swagger').expect(200);
    await request(app.getHttpServer()).get('/api/auth/ok').expect(200);
    const response = await request(app.getHttpServer()).get('/openapi.json').expect(200);
    expect(
      response.body.paths['/user-images/upload-url'].post.requestBody.content['application/json']
        .schema,
    ).toMatchObject({
      required: ['key'],
    });
    expect(
      response.body.paths['/organizations'].get.responses['200'].content['application/json'].schema
        .items.properties.role,
    ).toBeDefined();
    const authSchema = await request(app.getHttpServer())
      .get('/api/auth/open-api/generate-schema')
      .expect(200);
    expect(authSchema.body.paths['/organization/create']).toBeDefined();
  });

  it('exige sessão e permite CORS com cookies somente para a origem configurada', async () => {
    await request(app.getHttpServer()).get('/organizations').expect(401);
    await request(app.getHttpServer()).post('/user-images/upload-url').send({}).expect(401);
    await request(app.getHttpServer())
      .get('/user-images/019a1234-5678-7000-8000-123456789abc/download-url')
      .expect(401);
    const response = await request(app.getHttpServer())
      .options('/api/auth/sign-in/email')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('cadastra sem sessão, não reenvia ao entrar e reenvia o link somente quando solicitado', async () => {
    const signup = await owner
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:3000')
      .send({
        name: 'Owner',
        email: 'owner@example.com',
        password: 'test-password-123',
        callbackURL: '/convite/abc',
      })
      .expect(200);
    expect(signup.body.token).toBeNull();
    expect(JSON.stringify(signup.body)).not.toContain('test-password-123');
    expect(emails.sendEmailVerification).toHaveBeenCalledTimes(1);
    const sent = new URL(emails.sendEmailVerification.mock.calls[0]![0].url);
    expect(sent.searchParams.get('callbackURL')).toBe('/convite/abc');
    await owner.get('/api/auth/get-session').expect(200).expect('null');

    const blocked = await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('Origin', 'http://localhost:3000')
      .send({ email: 'owner@example.com', password: 'test-password-123' })
      .expect(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');
    expect(emails.sendEmailVerification).toHaveBeenCalledTimes(1);

    for (const email of ['owner@example.com', 'missing@example.com']) {
      await request(app.getHttpServer())
        .post('/api/auth/send-verification-email')
        .set('Origin', 'http://localhost:3000')
        .send({ email, callbackURL: '/convite/abc' })
        .expect(200)
        .expect({ status: true });
    }
    expect(emails.sendEmailVerification).toHaveBeenCalledTimes(2);
    const resent = new URL(emails.sendEmailVerification.mock.calls[1]![0].url);
    expect(resent.searchParams.get('callbackURL')).toBe('/convite/abc');

    await request(app.getHttpServer()).get('/api/auth/verify-email?token=invalid').expect(401);
    const verified = await owner
      .get(`/api/auth/verify-email?token=${verificationToken('owner@example.com')}`)
      .expect(200);
    expect(verified.headers['set-cookie']).toBeDefined();
  });

  it('autentica com cookie, rejeita senha inválida e permite foto sem empresa', async () => {
    const session = await owner.get('/api/auth/get-session').expect(200);
    expect(session.body.user.email).toBe('owner@example.com');
    await owner.get('/organizations').expect(200).expect([]);
    await owner.post('/user-images/upload-url').send({}).expect(400);
    await owner.post('/user-images/upload-url').send({ key: 'user-image' }).expect(201);
    await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .send({ email: 'owner@example.com', password: 'wrong-password' })
      .expect(401);
  });

  it('não permite definir o papel global pelo cadastro nem pelo /update-user', async () => {
    const session = await owner.get('/api/auth/get-session').expect(200);
    expect(session.body.user.role).toBe('user');
    await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:3000')
      .send({
        name: 'Intruso',
        email: 'intruder@example.com',
        password: 'password123',
        role: 'superuser',
      })
      .expect(200);
    // O cadastro troca o valor enviado pelo padrão do campo.
    expect(store.user.find((user) => user.email === 'intruder@example.com')?.role).toBe('user');
    await owner
      .post('/api/auth/update-user')
      .set('Origin', 'http://localhost:3000')
      .send({ role: 'superuser' })
      .expect(400);
    const after = await owner.get('/api/auth/get-session').expect(200);
    expect(after.body.user.role).toBe('user');
  });

  it('exige sessão e empresa ativa para consultar taxas', async () => {
    await request(app.getHttpServer()).get('/card-fees').expect(401);
    await owner.get('/card-fees').expect(403);
  });

  it('cria organização, lista e seleciona como ativa', async () => {
    // Nenhum usuário cria empresas pela rota nativa.
    await owner
      .post('/api/auth/organization/create')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Owner Org', slug: 'owner-org' })
      .expect(403);
    const created = await createOrganization(owner, { name: 'Owner Org', slug: 'owner-org' });
    organizationId = created.id;
    expect(organizationId).toBeTruthy();
    // Sem contexto de autor, a empresa registra o proprietário e o vínculo fica sem
    // autor, em vez de atribuir a criação à pessoa errada.
    const ownerId = userIdOf('owner@example.com');
    expect(store.organization.find((entry) => entry.id === organizationId)).toMatchObject({
      createdBy: ownerId,
      updatedBy: ownerId,
      updatedAt: expect.any(Date),
    });
    expect(
      store.member.find((entry) => entry.organizationId === organizationId)?.createdBy ?? null,
    ).toBeNull();
    expect(created).not.toHaveProperty('createdBy');
    const list = await owner.get('/api/auth/organization/list').expect(200);
    expect(list.body).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: organizationId })]),
    );
    await owner
      .post('/api/auth/organization/set-active')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId })
      .expect(200);
    const activeSession = await owner.get('/api/auth/get-session').expect(200);
    expect(activeSession.body.session.activeOrganizationId).toBe(organizationId);
  });

  it('grava como autor quem age pela área do superusuário, sem vazar entre chamadas', async () => {
    const agent = request.agent(app.getHttpServer());
    await signUpVerified(agent, {
      name: 'Actor Owner',
      email: 'actor-owner@example.com',
      password: 'test-password-123',
    });
    const ownerId = userIdOf('actor-owner@example.com');
    const [created] = await Promise.all([
      runAsActor('superuser-actor', () =>
        createAsSystem({ name: 'Actor Org', slug: 'actor-org', userId: ownerId }),
      ),
      // Chamada simultânea sem contexto: não herda o autor da outra.
      createAsSystem({ name: 'Plain Org', slug: 'plain-org', userId: ownerId }),
    ]);
    expect(store.organization.find((entry) => entry.id === created.id)).toMatchObject({
      createdBy: 'superuser-actor',
      updatedBy: 'superuser-actor',
    });
    expect(store.member.find((entry) => entry.organizationId === created.id)).toMatchObject({
      userId: ownerId,
      role: 'owner',
      createdBy: 'superuser-actor',
      updatedBy: 'superuser-actor',
    });
    expect(store.organization.find((entry) => entry.slug === 'plain-org')).toMatchObject({
      createdBy: ownerId,
    });

    await signUpVerified(request.agent(app.getHttpServer()), {
      name: 'Actor Member',
      email: 'actor-member@example.com',
      password: 'test-password-123',
    });
    const otherId = userIdOf('actor-member@example.com');
    await runAsActor('superuser-actor', () =>
      addAsSystem({ userId: otherId, organizationId: created.id, role: 'member' }),
    );
    expect(
      store.member.find((entry) => entry.organizationId === created.id && entry.userId === otherId),
    ).toMatchObject({ createdBy: 'superuser-actor', updatedBy: 'superuser-actor' });
  });

  it('consulta somente as taxas da empresa ativa', async () => {
    const response = await owner.get('/card-fees').expect(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.body).toEqual([
      {
        id: '019a1234-5678-7000-8000-123456789abc',
        name: 'Visa / Mastercard',
        provider: { id: '019a1234-5678-7000-8000-123456789def', name: 'InfinitePay', logo: null },
        channel: 'Presencial',
        logo: null,
        rates: [{ installments: 2, ratePercent: '3.94' }],
      },
    ]);
  });

  it('envia convite por e-mail e o convidado aceita depois de confirmar a conta', async () => {
    const inviter = request.agent(app.getHttpServer());
    await signUpVerified(inviter, {
      name: 'Inviter',
      email: 'inviter@example.com',
      password: 'test-password-123',
    });
    const company = {
      body: await createOrganization(inviter, { name: 'Invite Org', slug: 'invite-org' }),
    };
    const invite = (body: Record<string, unknown>) =>
      inviter
        .post('/api/auth/organization/invite-member')
        .set('Origin', 'http://localhost:3000')
        .send({ role: 'member', organizationId: company.body.id, ...body });

    emails.sendInvitation.mockRejectedValueOnce(new Error('private-smtp-detail'));
    const failed = await invite({ email: 'invitee@example.com' }).expect(502);
    expect(failed.body.code).toBe('INVITATION_EMAIL_FAILED');
    expect(JSON.stringify(failed.body)).not.toContain('private-smtp-detail');
    const resend = await invite({ email: 'invitee@example.com', resend: true }).expect(400);
    expect(resend.body.code).toBe('INVITATION_RESEND_UNSUPPORTED');

    // Convidar novamente cancela o convite pendente anterior e envia outro e-mail.
    const invited = await invite({ email: 'invitee@example.com' }).expect(200);
    expect(emails.sendInvitation).toHaveBeenLastCalledWith({
      id: invited.body.id,
      email: 'invitee@example.com',
      role: 'member',
      expiresAt: expect.any(Date),
      organizationName: 'Invite Org',
      inviter: expect.objectContaining({ name: 'Inviter', email: 'inviter@example.com' }),
    });
    expect(
      store.invitation.filter(
        (entry) => entry.email === 'invitee@example.com' && entry.status === 'pending',
      ),
    ).toHaveLength(1);

    const invitee = request.agent(app.getHttpServer());
    const signup = await signUpVerified(invitee, {
      name: 'Invitee',
      email: 'invitee@example.com',
      password: 'test-password-123',
    });
    const details = await invitee
      .get(`/api/auth/organization/get-invitation?id=${invited.body.id}`)
      .expect(200);
    expect(details.body).toMatchObject({ organizationName: 'Invite Org', role: 'member' });
    await invitee
      .post('/api/auth/organization/accept-invitation')
      .set('Origin', 'http://localhost:3000')
      .send({ invitationId: invited.body.id })
      .expect(200);
    // O vínculo aceito registra quem convidou como autor.
    const inviterId = userIdOf('inviter@example.com');
    expect(
      store.member.find(
        (entry) => entry.organizationId === company.body.id && entry.userId === signup.body.user.id,
      ),
    ).toMatchObject({ createdBy: inviterId, updatedBy: inviterId });
  });

  it('redefine a senha pelo token enviado e encerra as sessões existentes', async () => {
    const agent = request.agent(app.getHttpServer());
    await signUpVerified(agent, {
      name: 'Reset',
      email: 'reset@example.com',
      password: 'old-password-123',
    });
    for (const email of ['reset@example.com', 'missing@example.com']) {
      await request(app.getHttpServer())
        .post('/api/auth/request-password-reset')
        .set('Origin', 'http://localhost:3000')
        .send({ email })
        .expect(200);
    }
    expect(emails.sendPasswordReset).toHaveBeenCalledTimes(1);
    const { token } = emails.sendPasswordReset.mock.calls[0]![0];
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .set('Origin', 'http://localhost:3000')
      .send({ token, newPassword: 'new-password-123' })
      .expect(200);
    await agent.get('/api/auth/get-session').expect(200).expect('null');
    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .set('Origin', 'http://localhost:3000')
      .send({ token, newPassword: 'other-password-123' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('Origin', 'http://localhost:3000')
      .send({ email: 'reset@example.com', password: 'old-password-123' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('Origin', 'http://localhost:3000')
      .send({ email: 'reset@example.com', password: 'new-password-123' })
      .expect(200);
  });

  it('renova por duas horas somente a sessão validada e não recupera sessões expiradas', async () => {
    const agent = request.agent(app.getHttpServer());
    const signup = await signUpVerified(agent, {
      name: 'Sliding',
      email: 'sliding@example.com',
      password: 'test-password-123',
    });
    const current = store.session.find((entry) => entry.userId === signup.body.user.id)!;
    const otherLogin = await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .send({ email: 'sliding@example.com', password: 'test-password-123' })
      .expect(200);
    const other = store.session.find((entry) => entry.token === otherLogin.body.token)!;
    const otherExpiry = new Date(other.expiresAt).getTime();
    const createdAt = new Date(current.createdAt).getTime();
    expect(new Date(current.expiresAt).getTime() - createdAt).toBeCloseTo(7_200_000, -3);

    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const now = new Date(Date.now() + 60 * 60 * 1000);
      vi.setSystemTime(now);
      const session = await agent.get('/api/auth/get-session').expect(200);
      expect(new Date(session.body.session.expiresAt).getTime()).toBe(now.getTime() + 7_200_000);
      expect(session.headers['set-cookie']).toEqual(
        expect.arrayContaining([expect.stringContaining('Max-Age=7200')]),
      );

      // Passa do vencimento original: o cookie renovado ainda permite autenticar.
      vi.setSystemTime(new Date(now.getTime() + 90 * 60 * 1000));
      const protectedResponse = await agent
        .post('/user-images/upload-url')
        .send({ key: 'user-image' })
        .expect(201); // Foto pessoal independe de organização ativa.
      expect(protectedResponse.headers['set-cookie']).toEqual(
        expect.arrayContaining([expect.stringContaining('Max-Age=7200')]),
      );
      const renewed = store.session.find((entry) => entry.id === current.id)!;
      expect(new Date(renewed.expiresAt).getTime()).toBe(Date.now() + 7_200_000);
      expect(
        new Date(store.session.find((entry) => entry.id === other.id)!.expiresAt).getTime(),
      ).toBe(otherExpiry);

      vi.setSystemTime(new Date(Date.now() + 7_200_001));
      await agent.post('/user-images/upload-url').send({ key: 'user-image' }).expect(401);
      expect(store.session.find((entry) => entry.id === current.id)).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('valida JSON e parâmetros com Zod após autenticar', async () => {
    vi.clearAllMocks();
    await owner.post('/images/upload-url').send({ key: 'user-image' }).expect(400);
    await owner.post('/user-images/upload-url').send({ key: 'car-image' }).expect(400);
    await owner.post('/user-images/upload-url').send({ key: 'car-image/rear' }).expect(400);
    await owner.post('/user-images/upload-url').send({ key: 'user-image', size: 100 }).expect(400);
    await owner
      .post('/user-images/upload-url')
      .send({ key: 'user-image', id: 'custom' })
      .expect(400);
    await owner.get('/user-images/invalid/download-url').expect(400);
    expect(storage.presignUpload).not.toHaveBeenCalled();
    expect(repository.findById).not.toHaveBeenCalled();
  });

  it('executa upload, confirmação e leitura no escopo do usuário', async () => {
    const input = { key: 'user-image' };
    const upload = await owner.post('/user-images/upload-url').send(input).expect(201);
    imageId = upload.body.id;
    expect(upload.body.status).toBe('pending');
    expect(imageId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(storage.presignUpload).toHaveBeenCalledWith(
      `user-image/${store.user.find((entry) => entry.email === 'owner@example.com')!.id}/${imageId}`,
    );
    await owner.get(`/user-images/${imageId}/download-url`).expect(400);
    await owner.get(`/user-images/${imageId}/download-url`).expect(400);
    storage.head.mockResolvedValue({
      ContentLength: 100,
      ContentType: 'image/png',
    });
    await owner.post(`/user-images/${imageId}/complete`).expect(200);
    const download = await owner.get(`/user-images/${imageId}/download-url`).expect(200);
    expect(download.body.url).toBe('https://s3.example.com/download');
  });

  it('libera leitura da foto por 12 horas e atualiza nome e imagem pela rota nativa', async () => {
    const photo = await owner.get(`/user-images/${imageId}/download-url`).expect(200);
    expect(photo.body.expiresIn).toBe(43200);
    expect(storage.presignDownload).toHaveBeenLastCalledWith(
      `user-image/${store.user.find((entry) => entry.email === 'owner@example.com')!.id}/${imageId}`,
      43200,
    );
    const image = `http://localhost:3000/user-images/${imageId}`;
    await owner
      .post(`/user-images/${imageId}/attach`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Owner atualizado' })
      .expect(200);
    const session = await owner.get('/api/auth/get-session').expect(200);
    expect(session.body.user.name).toBe('Owner atualizado');
    expect(session.body.user.image).toBe(image);
    expect(session.body.user.email).toBe('owner@example.com');
  });

  it('mantém a foto e permite remoção sem empresa ativa', async () => {
    const profile = store.user.find((entry) => entry.email === 'owner@example.com')!;
    const session = store.session.find((entry) => entry.userId === profile.id)!;
    const activeOrganizationId = session.activeOrganizationId;
    session.activeOrganizationId = null;
    try {
      await owner.get(`/user-images/${imageId}/download-url`).expect(200);
      await owner
        .post(`/user-images/${imageId}/attach`)
        .set('Origin', 'http://localhost:3000')
        .send({ name: 'Owner atualizado' })
        .expect(200);
      await owner
        .delete('/user-images/current')
        .set('Origin', 'http://localhost:3000')
        .send({ name: 'Owner atualizado' })
        .expect(200);
    } finally {
      session.activeOrganizationId = activeOrganizationId;
    }
  });

  it('remove a foto pelo endpoint de imagens sem alterar o e-mail', async () => {
    await owner
      .delete('/user-images/current')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Owner atualizado' })
      .expect(200);
    const session = await owner.get('/api/auth/get-session').expect(200);
    expect(session.body.user.image).toBeNull();
    expect(session.body.user.email).toBe('owner@example.com');
  });

  it('impede acesso a imagens e seleção de organização de outro usuário', async () => {
    await signUpVerified(outsider, {
      name: 'Other',
      email: 'other@example.com',
      password: 'test-password-123',
    });
    const otherOrg = await createOrganization(outsider, { name: 'Other Org', slug: 'other-org' });
    foreignOrganizationId = otherOrg.id;
    await outsider
      .post('/api/auth/organization/set-active')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId: foreignOrganizationId })
      .expect(200);
    await outsider.get(`/user-images/${imageId}/download-url`).expect(404);
    await outsider.get(`/user-images/${imageId}/download-url`).expect(404);
    const ownOrganizations = await owner.get('/organizations').expect(200);
    expect(ownOrganizations.body).toEqual([
      { id: organizationId, name: 'Owner Org', slug: 'owner-org', role: 'owner' },
    ]);
    expect(ownOrganizations.headers['cache-control']).toBe('private, no-store');
    const ownerUserId = store.user.find((entry) => entry.email === 'owner@example.com')!.id;
    const outsiderOrganizations = await outsider
      .get(`/organizations?userId=${ownerUserId}&organizationId=${organizationId}`)
      .expect(200);
    expect(outsiderOrganizations.body).toEqual([
      { id: foreignOrganizationId, name: 'Other Org', slug: 'other-org', role: 'owner' },
    ]);
    await outsider.post(`/user-images/${imageId}/complete`).expect(404);
    await outsider
      .post('/api/auth/organization/set-active')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId })
      .expect(403);
  });

  it('cria convites e aplica as permissões padrão de membros', async () => {
    const invitation = await owner
      .post('/api/auth/organization/invite-member')
      .set('Origin', 'http://localhost:3000')
      .send({ email: 'other@example.com', role: 'member', organizationId })
      .expect(200);
    await outsider
      .post('/api/auth/organization/accept-invitation')
      .set('Origin', 'http://localhost:3000')
      .send({ invitationId: invitation.body.id })
      .expect(200);
    await outsider
      .post('/api/auth/organization/set-active')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId })
      .expect(200);
    await outsider
      .post('/api/auth/organization/invite-member')
      .set('Origin', 'http://localhost:3000')
      .send({ email: 'third@example.com', role: 'admin', organizationId })
      .expect(403);
    await outsider.get(`/user-images/${imageId}/download-url`).expect(404);
    await outsider
      .post(`/user-images/${imageId}/attach`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Other' })
      .expect(404);
    const organizations = await outsider.get('/organizations').expect(200);
    expect(organizations.body).toEqual(
      expect.arrayContaining([
        { id: organizationId, name: 'Owner Org', slug: 'owner-org', role: 'member' },
      ]),
    );
  });

  it('gerencia nome, e-mail e endereço pela rota nativa sem alterar o código nem exigir empresa ativa', async () => {
    const user = store.user.find((entry) => entry.email === 'owner@example.com')!;
    const session = store.session.find((entry) => entry.userId === user.id)!;
    const active = session.activeOrganizationId;
    session.activeOrganizationId = null;
    try {
      const saved = await owner
        .post('/api/auth/organization/update')
        .set('Origin', 'http://localhost:3000')
        .send({
          organizationId,
          data: {
            name: '  Empresa atualizada  ',
            email: 'company@example.com',
            address: '  Rua Exemplo, 123 - Centro  ',
          },
        })
        .expect(200);
      expect(saved.body).toMatchObject({
        name: 'Empresa atualizada',
        email: 'company@example.com',
        slug: 'owner-org',
        address: 'Rua Exemplo, 123 - Centro',
      });
      // A autoria é gravada, mas não sai nas respostas nem é aceita no corpo.
      expect(saved.body).not.toHaveProperty('updatedBy');
      expect(saved.body).not.toHaveProperty('createdBy');
      const stored = store.organization.find((entry) => entry.id === organizationId)!;
      expect(stored.updatedBy).toBe(user.id);
      expect(stored.updatedAt).toBeInstanceOf(Date);
      await owner
        .post('/api/auth/organization/update')
        .set('Origin', 'http://localhost:3000')
        .send({ organizationId, data: { updatedBy: 'forjado', createdBy: 'forjado' } })
        .expect(200);
      expect(stored.updatedBy).toBe(user.id);
      expect(stored.createdBy).not.toBe('forjado');
      const details = await owner
        .get('/api/auth/organization/get-organization')
        .query({ organizationId })
        .expect(200);
      expect(details.body.email).toBe('company@example.com');
      expect(details.body.address).toBe('Rua Exemplo, 123 - Centro');
      for (const data of [
        { slug: 'novo-codigo' },
        { name: '   ' },
        { email: 'invalido' },
        { address: 'x'.repeat(501) },
      ]) {
        await owner
          .post('/api/auth/organization/update')
          .set('Origin', 'http://localhost:3000')
          .send({ organizationId, data })
          .expect(400);
      }
      await owner
        .post('/api/auth/organization/update')
        .set('Origin', 'http://localhost:3000')
        .send({ organizationId, data: { name: 'Owner Org', email: null } })
        .expect(200);
    } finally {
      session.activeOrganizationId = active;
    }
  });

  it('aplica permissões nativas ao editar a empresa e alterar cargos de membros reais', async () => {
    const member = store.member.find(
      (entry) => entry.organizationId === organizationId && entry.role === 'member',
    )!;
    const ownerMember = store.member.find(
      (entry) => entry.organizationId === organizationId && entry.role === 'owner',
    )!;
    const members = await owner
      .get('/api/auth/organization/list-members')
      .query({ organizationId, limit: 1, offset: 0, sortBy: 'id' })
      .expect(200);
    expect(members.body.total).toBe(2);
    expect(members.body.members).toHaveLength(1);
    expect(members.body.members[0].user).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
    });
    await outsider
      .post('/api/auth/organization/update')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, data: { name: 'Sem permissão' } })
      .expect(403);
    await outsider
      .post('/api/auth/organization/update-member-role')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, memberId: member.id, role: 'admin' })
      .expect(403);
    await owner
      .post('/api/auth/organization/update-member-role')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, memberId: member.id, role: 'admin' })
      .expect(200);
    expect(emails.sendMemberRoleChanged).toHaveBeenCalledTimes(1);
    // O hook recebe a pessoa alterada; o autor vem da sessão de quem alterou.
    expect(store.member.find((entry) => entry.id === member.id)?.updatedBy).toBe(
      ownerMember.userId,
    );
    expect(emails.sendMemberRoleChanged).toHaveBeenCalledWith({
      user: expect.objectContaining({ id: member.userId, email: 'other@example.com' }),
      organizationName: 'Owner Org',
      previousRole: 'member',
      role: 'admin',
    });
    await outsider
      .post('/api/auth/organization/update')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, data: { name: 'Owner Org', email: 'admin@example.com' } })
      .expect(200);
    expect(store.organization.find((entry) => entry.id === organizationId)?.updatedBy).toBe(
      member.userId,
    );
    await outsider
      .post('/api/auth/organization/update-member-role')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, memberId: ownerMember.id, role: 'member' })
      .expect(403);
    await owner
      .post('/api/auth/organization/update-member-role')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, memberId: member.id, role: 'member' })
      .expect(200);
    expect(emails.sendMemberRoleChanged).toHaveBeenLastCalledWith(
      expect.objectContaining({ previousRole: 'admin', role: 'member' }),
    );
    // Falha no e-mail não desfaz nem bloqueia a alteração já salva.
    emails.sendMemberRoleChanged.mockRejectedValueOnce(new Error('smtp'));
    await owner
      .post('/api/auth/organization/update-member-role')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, memberId: member.id, role: 'admin' })
      .expect(200);
    await owner
      .post('/api/auth/organization/update-member-role')
      .set('Origin', 'http://localhost:3000')
      .send({ organizationId, memberId: member.id, role: 'member' })
      .expect(200);
  });

  it('bloqueia todo acesso de uma conta excluída e libera de novo ao restaurar', async () => {
    const credentials = { email: 'deleted@example.com', password: 'test-password-123' };
    const agent = request.agent(app.getHttpServer());
    await signUpVerified(agent, { name: 'Deleted', ...credentials });
    const session = await agent.get('/api/auth/get-session').expect(200);
    // A marca de exclusão não sai nas respostas.
    expect(session.body.user).not.toHaveProperty('deletedAt');
    expect(session.body.user).not.toHaveProperty('deletedBy');

    // O que a área do superusuário faz: marca a conta e, depois, apaga as sessões.
    const stored = store.user.find((entry) => entry.email === credentials.email)!;
    stored.deletedAt = new Date();
    stored.deletedBy = 'superuser-actor';
    store.session = store.session.filter((entry) => entry.userId !== stored.id);
    await agent.get('/api/auth/get-session').expect(200).expect('null');
    await agent.get('/card-fees').expect(401);

    const signIn = () =>
      request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .set('Origin', 'http://localhost:3000')
        .send(credentials);
    const refused = await signIn().expect(403);
    expect(refused.body.code).toBe('ACCOUNT_DELETED');
    expect(store.session.some((entry) => entry.userId === stored.id)).toBe(false);

    // Redefinição de senha e novo link: mesma resposta, sem e-mail.
    const resets = emails.sendPasswordReset.mock.calls.length;
    const verifications = emails.sendEmailVerification.mock.calls.length;
    await request(app.getHttpServer())
      .post('/api/auth/request-password-reset')
      .set('Origin', 'http://localhost:3000')
      .send({ email: credentials.email })
      .expect(200);
    expect(emails.sendPasswordReset).toHaveBeenCalledTimes(resets);
    stored.emailVerified = false;
    await request(app.getHttpServer())
      .post('/api/auth/send-verification-email')
      .set('Origin', 'http://localhost:3000')
      .send({ email: credentials.email })
      .expect(200)
      .expect({ status: true });
    expect(emails.sendEmailVerification).toHaveBeenCalledTimes(verifications);
    stored.emailVerified = true;

    // Convite para a conta excluída é recusado antes de qualquer e-mail.
    const invitations = emails.sendInvitation.mock.calls.length;
    const invite = await owner
      .post('/api/auth/organization/invite-member')
      .set('Origin', 'http://localhost:3000')
      .send({ email: credentials.email, role: 'member', organizationId })
      .expect(400);
    expect(invite.body.code).toBe('USER_DELETED');
    expect(emails.sendInvitation).toHaveBeenCalledTimes(invitations);

    // Restaurada, a conta volta a entrar.
    stored.deletedAt = null;
    stored.deletedBy = null;
    await signIn().expect(200);
  });

  it('não cria sessão pela confirmação de e-mail de uma conta excluída', async () => {
    const email = 'deleted-unverified@example.com';
    await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Pending', email, password: 'test-password-123' })
      .expect(200);
    const stored = store.user.find((entry) => entry.email === email)!;
    stored.deletedAt = new Date();
    const agent = request.agent(app.getHttpServer());
    await agent.get(`/api/auth/verify-email?token=${verificationToken(email)}`);
    expect(store.session.some((entry) => entry.userId === stored.id)).toBe(false);
    await agent.get('/api/auth/get-session').expect(200).expect('null');
  });

  it('revoga acesso após remover vínculo e encerra a sessão no logout', async () => {
    const otherMember = store.member.find(
      (member) => member.organizationId === organizationId && member.role === 'member',
    );
    await owner
      .post('/api/auth/organization/remove-member')
      .set('Origin', 'http://localhost:3000')
      .send({ memberIdOrEmail: otherMember.id, organizationId })
      .expect(200);
    await outsider.get(`/user-images/${imageId}/download-url`).expect(404);
    await outsider
      .post(`/user-images/${imageId}/attach`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Other' })
      .expect(404);
    const organizations = await outsider.get('/organizations').expect(200);
    expect(organizations.body).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: organizationId })]),
    );
    await owner
      .post('/api/auth/sign-out')
      .set('Origin', 'http://localhost:3000')
      .send({})
      .expect(200);
    await owner.get(`/user-images/${imageId}/download-url`).expect(401);
  });

  it('rejeita origens não confiáveis em operações de autenticação', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('Origin', 'https://untrusted.example.com')
      .send({ email: 'owner@example.com', password: 'test-password-123' })
      .expect(403);
  });
});
