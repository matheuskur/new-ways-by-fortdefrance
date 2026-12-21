import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../../src/modules/auth/auth.factory.js';
import type { CustomersRepository } from '../../../src/modules/customers/customers.repository.js';
import { CustomersService } from '../../../src/modules/customers/customers.service.js';
import type { CustomerInput } from '../../../src/modules/customers/dto/customers.dto.js';
import type { OrganizationAccessService } from '../../../src/modules/organization/organization-access.service.js';
import { prismaError } from '../../prisma-error.js';

const customerId = '019a1234-5678-7000-8000-123456789001';
const existingId = '019a1234-5678-7000-8000-123456789002';
const session = { user: { id: 'user-1' } } as AuthSession;
const input: CustomerInput = {
  type: 'person',
  name: 'JOÃO DA SILVA',
  document: '52998224725',
  phone: '51996174061',
  email: null,
  birthDate: '1990-05-20',
  address: null,
};
const stored = {
  id: customerId,
  type: 'person' as const,
  name: input.name,
  tradeName: null,
  document: input.document,
  phone: input.phone,
  email: null,
  stateRegistration: null,
  birthDate: new Date('1990-05-20'),
  createdAt: new Date('2026-01-01T10:00:00.000Z'),
  updatedAt: new Date('2026-02-01T12:00:00.000Z'),
  createdBy: 'user-1',
  updatedBy: 'gone',
  address: null,
};
const documentConflict = prismaError('P2002', 'Customer');

function setup() {
  const repository = {
    list: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    findById: vi.fn().mockResolvedValue(stored),
    findIdByDocument: vi.fn().mockResolvedValue(existingId),
    findType: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue(customerId),
    update: vi.fn().mockResolvedValue(customerId),
    softDelete: vi.fn().mockResolvedValue({ id: customerId }),
    findUserNames: vi.fn().mockResolvedValue(new Map([['user-1', 'Ana']])),
  };
  const access = {
    requireActiveOrganization: vi.fn().mockResolvedValue('org-test'),
    requireManager: vi.fn().mockResolvedValue('org-test'),
  };
  const service = new CustomersService(
    repository as unknown as CustomersRepository,
    access as unknown as OrganizationAccessService,
  );
  return { repository, access, service };
}

describe('CustomersService', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it('devolve a página da busca com o tamanho fixo', async () => {
    await expect(ctx.service.list(session, { search: 'joão', page: 1 })).resolves.toEqual({
      customers: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });
    expect(ctx.repository.list).toHaveBeenCalledWith('org-test', 'joão', 1, 20);
  });

  it('cria com a autoria da sessão e devolve datas ISO, autores e endereço nulo', async () => {
    const created = await ctx.service.create(input, session);
    expect(ctx.repository.create).toHaveBeenCalledWith('org-test', input, 'user-1');
    expect(created).toMatchObject({
      id: customerId,
      address: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-02-01T12:00:00.000Z',
      createdBy: { id: 'user-1', name: 'Ana' },
      updatedBy: null,
    });
    expect(ctx.repository.findUserNames).toHaveBeenCalledWith(['user-1', 'gone']);
  });

  it('traduz o documento repetido, inclusive em corrida, com o id do cliente existente', async () => {
    ctx.repository.create.mockRejectedValue(documentConflict);
    const error = await ctx.service.create(input, session).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'CUSTOMER_DOCUMENT_TAKEN',
      customerId: existingId,
    });
    expect(ctx.repository.findIdByDocument).toHaveBeenCalledWith('org-test', input.document);

    ctx.repository.update.mockRejectedValue(documentConflict);
    await expect(ctx.service.update(customerId, input, session)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('não confunde outras violações com o documento repetido', async () => {
    // Restrição única de outro modelo (o endereço), não o documento do cliente.
    const other = prismaError('P2002', 'CustomerAddress');
    ctx.repository.create.mockRejectedValue(other);
    await expect(ctx.service.create(input, session)).rejects.toBe(other);
  });

  it('responde 404 para cliente de outra empresa ou excluído', async () => {
    ctx.repository.findById.mockResolvedValue(undefined);
    await expect(ctx.service.findOne(customerId, session)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    ctx.repository.update.mockResolvedValue(undefined);
    await expect(ctx.service.update(customerId, input, session)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    ctx.repository.softDelete.mockResolvedValue(undefined);
    await expect(ctx.service.remove(customerId, session)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('qualquer membro cadastra e edita; só proprietário e administrador excluem', async () => {
    await ctx.service.create(input, session);
    await ctx.service.update(customerId, input, session);
    expect(ctx.access.requireManager).not.toHaveBeenCalled();

    await ctx.service.remove(customerId, session);
    expect(ctx.access.requireManager).toHaveBeenCalledWith(
      session,
      'Somente proprietários e administradores podem excluir clientes.',
    );
    expect(ctx.repository.softDelete).toHaveBeenCalledWith('org-test', customerId, 'user-1');

    ctx.access.requireManager.mockRejectedValue(new ForbiddenException());
    ctx.repository.softDelete.mockClear();
    await expect(ctx.service.remove(customerId, session)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(ctx.repository.softDelete).not.toHaveBeenCalled();
  });

  it('recusa a troca de tipo na edição, distinguindo-a de cliente inexistente', async () => {
    ctx.repository.update.mockResolvedValue(null);
    ctx.repository.findType.mockResolvedValue('company');
    await expect(ctx.service.update(customerId, input, session)).rejects.toMatchObject({
      response: { code: 'CUSTOMER_TYPE_CHANGE' },
    });
  });
});
