import { beforeEach, describe, expect, it } from 'vitest';
import {
  CustomersRepository,
  customerSearchFilter,
} from '../../../src/modules/customers/customers.repository.js';
import type { CustomerInput } from '../../../src/modules/customers/dto/customers.dto.js';
import { escapeLike, normalizeSearch } from '../../../src/shared/database/search.js';
import { prismaError } from '../../prisma-error.js';
import { createPrismaMock } from '../prisma-mock.js';

const org = 'org-1';
const customerId = '019a1234-5678-7000-8000-123456789001';
const address = {
  zipCode: '90010000',
  street: 'Rua dos Andradas',
  number: null,
  complement: null,
  district: 'Centro Histórico',
  city: 'Porto Alegre',
  state: 'RS' as const,
  country: null,
};
const input: CustomerInput = {
  type: 'person',
  name: 'JOÃO DA SILVA',
  document: '52998224725',
  phone: '51996174061',
  email: null,
  birthDate: '1990-05-01',
  address,
};

describe('busca de clientes', () => {
  it('escapa curingas e a barra para valerem como texto', () => {
    expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
  });

  it('normaliza sem acentos e em minúsculas, como a coluna de busca', () => {
    expect(normalizeSearch('JOÃO CONCEIÇÃO')).toBe('joao conceicao');
  });

  it('procura no nome normalizado e no e-mail, com o termo escapado', () => {
    expect(customerSearchFilter(' João_% ')).toEqual({
      OR: [
        { searchName: { contains: 'joao\\_\\%' } },
        { email: { contains: 'joao\\_\\%', mode: 'insensitive' } },
      ],
    });
  });

  it('procura também no documento e no telefone quando o termo só tem dígitos e pontuação', () => {
    expect(customerSearchFilter('(51) 9961').OR).toEqual(
      expect.arrayContaining([{ phone: { contains: '519961' } }]),
    );
    expect(customerSearchFilter('529.982').OR).toEqual(
      expect.arrayContaining([
        { document: { contains: '529982' } },
        { phone: { contains: '529982' } },
      ]),
    );
    expect(customerSearchFilter('Ana 51').OR).toHaveLength(2);
  });

  it('procura o CNPJ alfanumérico em maiúsculas, sem pontuação', () => {
    const filter = customerSearchFilter('12.abc.345');
    expect(filter.OR).toEqual(expect.arrayContaining([{ document: { contains: '12ABC345' } }]));
    // Com letras, não é telefone.
    expect(filter.OR).toHaveLength(3);
    // Sem dígito, é só texto (nome ou e-mail).
    expect(customerSearchFilter('abcdef').OR).toHaveLength(2);
    // Menos de 3 caracteres não procura no documento.
    expect(customerSearchFilter('12').OR).toEqual([
      expect.anything(),
      expect.anything(),
      { phone: { contains: '12' } },
    ]);
  });

  it('não filtra sem termo', () => {
    expect(customerSearchFilter('  ')).toEqual({});
    expect(customerSearchFilter(undefined)).toEqual({});
  });
});

describe('CustomersRepository', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let repository: CustomersRepository;
  const active = { organizationId: org, deletedAt: null };

  beforeEach(() => {
    mock = createPrismaMock();
    repository = new CustomersRepository(mock.service);
  });

  it('filtra pela empresa e esconde excluídos em toda leitura e escrita', async () => {
    mock.prisma.customer.findMany.mockResolvedValue([]);
    mock.prisma.customer.count.mockResolvedValue(0);
    mock.prisma.customer.update.mockRejectedValue(prismaError('P2025'));

    await repository.list(org, undefined, 0, 20);
    await repository.findById(org, customerId);
    await repository.findIdByDocument(org, input.document);
    await repository.findType(org, customerId);
    await repository.update(org, customerId, input, 'u1');
    await repository.softDelete(org, customerId, 'u1');

    const calls = [
      ...mock.prisma.customer.findMany.mock.calls,
      ...mock.prisma.customer.count.mock.calls,
      ...mock.prisma.customer.findFirst.mock.calls,
      ...mock.prisma.customer.update.mock.calls,
    ];
    expect(calls).toHaveLength(7);
    for (const [args] of calls) expect(args.where).toMatchObject(active);
  });

  it('cria cliente e endereço numa escrita aninhada, com busca normalizada e autoria', async () => {
    mock.prisma.customer.create.mockResolvedValue({ id: customerId });

    await expect(repository.create(org, input, 'u1')).resolves.toBe(customerId);

    const { address: _address, birthDate: _birthDate, ...customer } = input;
    expect(mock.prisma.customer.create).toHaveBeenCalledWith({
      data: {
        ...customer,
        tradeName: null,
        stateRegistration: null,
        searchName: 'joao da silva',
        birthDate: new Date('1990-05-01'),
        organizationId: org,
        createdBy: 'u1',
        updatedBy: 'u1',
        address: { create: { ...address, createdBy: 'u1', updatedBy: 'u1' } },
      },
      select: { id: true },
    });
  });

  it('não cria endereço quando o cliente vem sem ele', async () => {
    mock.prisma.customer.create.mockResolvedValue({ id: customerId });
    await repository.create(org, { ...input, address: null }, 'u1');
    expect(mock.prisma.customer.create.mock.calls[0]![0].data.address).toBeUndefined();
  });

  it('edita o cliente e faz upsert do endereço, ou o remove quando vem nulo', async () => {
    mock.prisma.customer.update.mockResolvedValue({ id: customerId });

    await expect(repository.update(org, customerId, input, 'u2')).resolves.toBe(customerId);
    expect(mock.prisma.customer.update.mock.calls[0]![0].data.address).toEqual({
      upsert: {
        create: { ...address, createdBy: 'u2', updatedBy: 'u2' },
        update: { ...address, updatedBy: 'u2' },
      },
    });
    expect(mock.prisma.customerAddress.deleteMany).not.toHaveBeenCalled();

    await repository.update(org, customerId, { ...input, address: null }, 'u2');
    expect(mock.prisma.customerAddress.deleteMany).toHaveBeenCalledWith({
      where: { customerId },
    });
  });

  it('não toca no endereço quando o cliente não existe na empresa', async () => {
    mock.prisma.customer.update.mockRejectedValue(prismaError('P2025'));
    await expect(
      repository.update(org, customerId, { ...input, address: null }, 'u1'),
    ).resolves.toBeNull();
    expect(mock.prisma.customerAddress.deleteMany).not.toHaveBeenCalled();
  });

  it('exclui logicamente, registrando quem excluiu', async () => {
    mock.prisma.customer.update.mockResolvedValue({ id: customerId });
    await repository.softDelete(org, customerId, 'u1');
    expect(mock.prisma.customer.update).toHaveBeenCalledWith({
      where: { id: customerId, ...active },
      data: { deletedAt: expect.any(Date), deletedBy: 'u1' },
      select: { id: true },
    });
  });
});
