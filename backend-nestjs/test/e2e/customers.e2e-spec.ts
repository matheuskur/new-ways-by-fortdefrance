import 'reflect-metadata';
import { StandardSchemaValidationPipe, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../../src/modules/auth/auth.guard.js';
import type { AuthenticatedRequest } from '../../src/modules/auth/auth.guard.js';
import { CustomersController } from '../../src/modules/customers/customers.controller.js';
import { CustomersRepository } from '../../src/modules/customers/customers.repository.js';
import { CustomersService } from '../../src/modules/customers/customers.service.js';
import type { CustomerInput } from '../../src/modules/customers/dto/customers.dto.js';
import { OrganizationAccessService } from '../../src/modules/organization/organization-access.service.js';
import { OrganizationRepository } from '../../src/modules/organization/organization.repository.js';
import { authSession } from '../fixtures/auth.js';
import { prismaError } from '../prisma-error.js';

const customerId = '019a1234-5678-7000-8000-123456789001';
const existingId = '019a1234-5678-7000-8000-123456789002';
const missingId = '019a1234-5678-7000-8000-123456789003';
const body = {
  type: 'person',
  name: 'joão da silva',
  document: '529.982.247-25',
  phone: '(51) 9 9617-4061',
  email: '',
  birthDate: null,
  address: {
    zipCode: '90010-000',
    street: 'Rua dos Andradas',
    number: null,
    complement: null,
    district: 'Centro Histórico',
    city: 'Porto Alegre',
    state: 'RS',
  },
};
const address = { ...body.address, zipCode: '90010000', country: null };
const stored = {
  id: customerId,
  type: 'person' as const,
  name: 'JOÃO DA SILVA',
  tradeName: null,
  document: '52998224725',
  phone: '51996174061',
  email: null,
  stateRegistration: null,
  birthDate: null,
  address,
  createdAt: new Date('2026-01-01T10:00:00.000Z'),
  updatedAt: new Date('2026-02-01T12:30:00.000Z'),
  createdBy: 'owner',
  updatedBy: 'member',
};
const response = {
  ...stored,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-02-01T12:30:00.000Z',
  createdBy: { id: 'owner', name: 'Dona da Empresa' },
  updatedBy: { id: 'member', name: 'Membro' },
};
const documentConflict = () => prismaError('P2002', 'Customer');
const companyBody = {
  type: 'company',
  name: 'marisete de oliveira kur',
  document: '23.277.143/0001-40',
  tradeName: 'fort de france - servicos automotivos',
  stateRegistration: 'isento',
  phone: '(51) 2121-6600',
  email: '',
  address: null,
};
// Controller, validação, service e autorização reais; banco e sessão simulados.
describe('Clientes HTTP', () => {
  let app: INestApplication;
  const repository = {
    list: vi.fn(async (organizationId: string) =>
      organizationId === 'org-test'
        ? {
            rows: [
              {
                id: customerId,
                type: 'person',
                name: stored.name,
                tradeName: null,
                document: stored.document,
                phone: stored.phone,
                email: null,
                city: 'Porto Alegre',
                state: 'RS',
                country: null,
              },
            ],
            total: 1,
          }
        : { rows: [], total: 0 },
    ),
    findById: vi.fn(async (organizationId: string, id: string) =>
      organizationId === 'org-test' && id === customerId ? stored : undefined,
    ),
    findIdByDocument: vi.fn(async (_organizationId: string, document: string) =>
      ['11144477735', '00000000000191'].includes(document) ? existingId : undefined,
    ),
    findType: vi.fn(async (_organizationId: string, id: string) =>
      id === customerId ? 'person' : null,
    ),
    create: vi.fn(async (_organizationId: string, data: CustomerInput) => {
      if (data.document === '11144477735') throw documentConflict();
      return customerId;
    }),
    update: vi.fn(async (organizationId: string, id: string, data: CustomerInput) =>
      organizationId === 'org-test' && id === customerId && data.type === 'person' ? id : undefined,
    ),
    softDelete: vi.fn(async (organizationId: string, id: string) =>
      organizationId === 'org-test' && id === customerId ? { id } : undefined,
    ),
    findUserNames: vi.fn(
      async () =>
        new Map([
          ['owner', 'Dona da Empresa'],
          ['member', 'Membro'],
        ]),
    ),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CustomersController],
      providers: [
        CustomersService,
        OrganizationAccessService,
        { provide: CustomersRepository, useValue: repository },
        {
          provide: OrganizationRepository,
          useValue: {
            findMembership: vi.fn(async (organizationId: string, userId: string) =>
              organizationId === 'outsider-company'
                ? undefined
                : { role: userId === 'member' ? 'member' : 'owner' },
            ),
          },
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
          if (!req.headers['x-test-user']) throw new UnauthorizedException();
          req.authSession = {
            ...authSession,
            user: { ...authSession.user, id: String(req.headers['x-test-user']) },
            session: {
              ...authSession.session,
              activeOrganizationId: String(req.headers['x-test-company'] ?? 'org-test'),
            },
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  beforeEach(() => vi.clearAllMocks());

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());

  it('exige sessão e vínculo com a empresa ativa', async () => {
    await http().get('/customers').expect(401);
    await http().post('/customers').send(body).expect(401);
    await http()
      .get('/customers')
      .set('x-test-user', 'member')
      .set('x-test-company', 'outsider-company')
      .expect(403);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('busca com página e devolve o contrato da lista sem cache', async () => {
    const res = await http()
      .get('/customers')
      .query({ search: 'joao', page: '0' })
      .set('x-test-user', 'member')
      .expect(200);
    expect(res.body).toEqual({
      customers: [
        {
          id: customerId,
          type: 'person',
          name: 'JOÃO DA SILVA',
          tradeName: null,
          document: '52998224725',
          phone: '51996174061',
          email: null,
          city: 'Porto Alegre',
          state: 'RS',
          country: null,
        },
      ],
      total: 1,
      page: 0,
      pageSize: 20,
    });
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(repository.list).toHaveBeenCalledWith('org-test', 'joao', 0, 20);
    await http().get('/customers').query({ page: '-1' }).set('x-test-user', 'member').expect(400);
  });

  it('detalha o cliente com endereço, datas ISO e autores', async () => {
    const res = await http()
      .get(`/customers/${customerId}`)
      .set('x-test-user', 'member')
      .expect(200);
    expect(res.body).toEqual(response);
    expect(res.headers['cache-control']).toBe('private, no-store');
    await http().get(`/customers/${missingId}`).set('x-test-user', 'member').expect(404);
    await http().get('/customers/nao-e-uuid').set('x-test-user', 'member').expect(400);
  });

  it('membro cadastra e edita com os dados normalizados e a autoria da sessão', async () => {
    const created = await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send(body)
      .expect(201);
    expect(created.body).toEqual(response);
    expect(created.headers['cache-control']).toBe('private, no-store');
    expect(repository.create).toHaveBeenCalledWith(
      'org-test',
      {
        type: 'person',
        name: 'JOÃO DA SILVA',
        document: '52998224725',
        phone: '51996174061',
        email: null,
        birthDate: null,
        address,
      },
      'member',
    );

    await http()
      .patch(`/customers/${customerId}`)
      .set('x-test-user', 'member')
      .send(body)
      .expect(200);
    expect(repository.update).toHaveBeenCalledWith(
      'org-test',
      customerId,
      expect.objectContaining({ document: '52998224725' }),
      'member',
    );
    await http()
      .patch(`/customers/${missingId}`)
      .set('x-test-user', 'member')
      .send(body)
      .expect(404);
  });

  it('recusa CPF inválido e campos fora do contrato', async () => {
    const res = await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send({ ...body, document: '111.111.111-11' })
      .expect(400);
    expect(JSON.stringify(res.body)).toContain('CPF inválido.');
    await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send({ ...body, createdBy: 'outro' })
      .expect(400);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('cadastra endereço no exterior e exige CEP, bairro e UF no Brasil', async () => {
    const foreign = {
      zipCode: '',
      street: 'Rua Augusta',
      number: '100',
      complement: null,
      district: '',
      city: 'Lisboa',
      state: '',
      country: 'Portugal',
    };
    await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send({ ...body, address: foreign })
      .expect(201);
    expect(repository.create).toHaveBeenLastCalledWith(
      'org-test',
      expect.objectContaining({
        address: { ...foreign, zipCode: null, district: null, state: null },
      }),
      'member',
    );

    repository.create.mockClear();
    const res = await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send({ ...body, address: { ...foreign, country: null } })
      .expect(400);
    expect(JSON.stringify(res.body)).toContain('CEP inválido.');
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('responde 409 com o código e o cliente existente quando o CPF já está na empresa', async () => {
    const res = await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send({ ...body, document: '111.444.777-35' })
      .expect(409);
    expect(res.body).toMatchObject({ code: 'CUSTOMER_DOCUMENT_TAKEN', customerId: existingId });
  });

  it('cadastra pessoa jurídica com CNPJ, fixo e inscrição estadual normalizados', async () => {
    await http().post('/customers').set('x-test-user', 'member').send(companyBody).expect(201);
    expect(repository.create).toHaveBeenCalledWith(
      'org-test',
      {
        type: 'company',
        name: 'MARISETE DE OLIVEIRA KUR',
        document: '23277143000140',
        tradeName: 'FORT DE FRANCE - SERVICOS AUTOMOTIVOS',
        stateRegistration: 'ISENTO',
        phone: '5121216600',
        email: null,
        address: null,
      },
      'member',
    );
    await http()
      .post('/customers')
      .set('x-test-user', 'member')
      .send({ ...companyBody, document: '12.abc.345/01de-35', stateRegistration: '096/0123456' })
      .expect(201);
    expect(repository.create).toHaveBeenLastCalledWith(
      'org-test',
      expect.objectContaining({ document: '12ABC34501DE35', stateRegistration: '0960123456' }),
      'member',
    );
  });

  it('valida os campos conforme o tipo', async () => {
    const invalid = [
      { ...companyBody, document: '23.277.143/0001-41' },
      { ...companyBody, stateRegistration: 'abc' },
      { ...companyBody, phone: '(51) 9121-6600' },
      { ...companyBody, birthDate: '1990-01-01' },
      { ...body, tradeName: 'X' },
      { ...body, phone: '(51) 2121-6600' },
      { ...body, type: 'other' },
    ];
    for (const payload of invalid)
      await http().post('/customers').set('x-test-user', 'member').send(payload).expect(400);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('recusa trocar o tipo na edição', async () => {
    const res = await http()
      .patch(`/customers/${customerId}`)
      .set('x-test-user', 'member')
      .send(companyBody)
      .expect(400);
    expect(res.body).toMatchObject({ code: 'CUSTOMER_TYPE_CHANGE' });
  });

  it('só proprietário e administrador excluem, logicamente', async () => {
    await http().delete(`/customers/${customerId}`).set('x-test-user', 'member').expect(403);
    expect(repository.softDelete).not.toHaveBeenCalled();
    await http().delete(`/customers/${customerId}`).set('x-test-user', 'owner').expect(204);
    expect(repository.softDelete).toHaveBeenCalledWith('org-test', customerId, 'owner');
    await http().delete(`/customers/${missingId}`).set('x-test-user', 'owner').expect(404);
  });
});
