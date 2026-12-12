import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../../src/modules/auth/auth.factory.js';
import type { CustomersRepository } from '../../../src/modules/customers/customers.repository.js';
import { CustomersService } from '../../../src/modules/customers/customers.service.js';
import type { CustomerInput } from '../../../src/modules/customers/dto/customers.dto.js';
import type { OrganizationAccessService } from '../../../src/modules/organization/organization-access.service.js';

const customerId = '019a1234-5678-7000-8000-123456789001';
const existingId = '019a1234-5678-7000-8000-123456789002';
const session = { user: { id: 'user-1' } } as AuthSession;
const input: CustomerInput = {
  name: 'JOÃO DA SILVA',
  cpf: '52998224725',
  phone: '51996174061',
  email: null,
  birthDate: '1990-05-20',
  address: null,
};
const stored = {
  id: customerId,
  name: input.name,
  cpf: input.cpf,
  phone: input.phone,
  email: null,
  birthDate: '1990-05-20',
  createdAt: new Date('2026-01-01T10:00:00.000Z'),
  updatedAt: new Date('2026-02-01T12:00:00.000Z'),
  createdBy: 'user-1',
  updatedBy: 'gone',
  // O `left join` sem endereço devolve as colunas nulas.
  address: {
    zipCode: null,
    street: null,
    number: null,
    complement: null,
    district: null,
    city: null,
    state: null,
  },
};
const cpfConflict = new Error('db', {
  cause: { code: '23505', constraint: 'customers_organization_cpf_key' },
});

function setup() {
  const repository = {
    list: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    findById: vi.fn().mockResolvedValue(stored),
    findIdByCpf: vi.fn().mockResolvedValue(existingId),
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

  it('traduz o CPF repetido, inclusive em corrida, com o id do cliente existente', async () => {
    ctx.repository.create.mockRejectedValue(cpfConflict);
    const error = await ctx.service.create(input, session).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'CUSTOMER_CPF_TAKEN',
      customerId: existingId,
    });
    expect(ctx.repository.findIdByCpf).toHaveBeenCalledWith('org-test', input.cpf);

    ctx.repository.update.mockRejectedValue(cpfConflict);
    await expect(ctx.service.update(customerId, input, session)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('não confunde outras violações com o CPF repetido', async () => {
    const other = new Error('db', { cause: { code: '23505', constraint: 'outra' } });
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
});
