import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { nullIfNotFound } from '../../shared/database/prisma-errors.js';
import { escapeLike, normalizeSearch } from '../../shared/database/search.js';
import type { CustomerInput } from './dto/customers.dto.js';

/**
 * Filtro da busca. Nome, nome fantasia e e-mail são comparados sem acentos e sem
 * caixa. O documento é procurado com o termo reduzido a letras maiúsculas e
 * dígitos ("12.abc" procura "12ABC"), quando ele tem ao menos 3 desses
 * caracteres, algum dígito e nenhum espaço ("Ana 51" é nome). Um termo só de dígitos e pontuação ("(51) 9961")
 * também procura no telefone. Documento e telefone são gravados sem pontuação.
 */
export function customerSearchFilter(search: string | undefined): Prisma.CustomerWhereInput {
  const term = search?.trim();
  if (!term) return {};
  const normalized = escapeLike(normalizeSearch(term));
  const conditions: Prisma.CustomerWhereInput[] = [
    { searchName: { contains: normalized } },
    { email: { contains: normalized, mode: 'insensitive' } },
  ];
  const document = term.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[\dA-Za-z.\-/]+$/.test(term) && /\d/.test(document) && document.length >= 3) {
    conditions.push({ document: { contains: document } });
  }
  const digits = term.replace(/\D/g, '');
  if (digits && /^[\d\s.\-()/]+$/.test(term)) {
    conditions.push({ phone: { contains: digits } });
  }
  return { OR: conditions };
}

const summary = {
  id: true,
  type: true,
  name: true,
  tradeName: true,
  document: true,
  phone: true,
  email: true,
} satisfies Prisma.CustomerSelect;

const details = {
  ...summary,
  stateRegistration: true,
  birthDate: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  updatedBy: true,
  address: {
    select: {
      zipCode: true,
      street: true,
      number: true,
      complement: true,
      district: true,
      city: true,
      state: true,
      country: true,
    },
  },
} satisfies Prisma.CustomerSelect;

export type StoredCustomer = Prisma.CustomerGetPayload<{ select: typeof details }>;

/**
 * Colunas gravadas a partir da entrada. Os campos que não valem no tipo ficam
 * nulos, e a busca usa o nome (e o nome fantasia) normalizado.
 */
function customerData(data: CustomerInput) {
  const { type, name, document, phone, email } = data;
  if (data.type === 'person')
    return {
      type,
      name,
      document,
      phone,
      email,
      tradeName: null,
      stateRegistration: null,
      searchName: normalizeSearch(name),
      birthDate: data.birthDate ? new Date(data.birthDate) : null,
    };
  return {
    type,
    name,
    document,
    phone,
    email,
    tradeName: data.tradeName,
    stateRegistration: data.stateRegistration,
    searchName: normalizeSearch([name, data.tradeName].filter(Boolean).join(' ')),
    birthDate: null,
  };
}

/** Clientes não excluídos da empresa. */
function activeCustomer(organizationId: string) {
  return { organizationId, deletedAt: null };
}

@Injectable()
export class CustomersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Clientes da empresa, por nome, com cidade e UF e o total para a paginação. */
  async list(organizationId: string, search: string | undefined, page: number, pageSize: number) {
    const where = { ...activeCustomer(organizationId), ...customerSearchFilter(search) };
    const [customers, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        select: { ...summary, address: { select: { city: true, state: true, country: true } } },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: page * pageSize,
        take: pageSize,
      }),
      this.prisma.customer.count({ where }),
    ]);
    const rows = customers.map(({ address, ...customer }) => ({
      ...customer,
      city: address?.city ?? null,
      state: address?.state ?? null,
      country: address?.country ?? null,
    }));
    return { rows, total };
  }

  /** Cliente da empresa com o endereço (nulo quando não há). */
  findById(organizationId: string, id: string) {
    return this.prisma.customer.findFirst({
      where: { id, ...activeCustomer(organizationId) },
      select: details,
    });
  }

  /** Id do cliente com o CPF ou CNPJ, para indicar o cadastro existente no conflito. */
  async findIdByDocument(organizationId: string, document: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { document, ...activeCustomer(organizationId) },
      select: { id: true },
    });
    return customer?.id;
  }

  /** Tipo do cliente, para distinguir a troca de tipo (recusada) de cliente inexistente. */
  async findType(organizationId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, ...activeCustomer(organizationId) },
      select: { type: true },
    });
    return customer?.type ?? null;
  }

  /** Cria o cliente e o endereço numa única escrita aninhada (atômica). */
  async create(organizationId: string, data: CustomerInput, actorId: string) {
    const author = { createdBy: actorId, updatedBy: actorId };
    const customer = await this.prisma.customer.create({
      data: {
        ...customerData(data),
        ...author,
        organizationId,
        address: data.address ? { create: { ...data.address, ...author } } : undefined,
      },
      select: { id: true },
    });
    return customer.id;
  }

  /**
   * Edita o cliente e substitui o endereço na mesma transação: `null` remove o
   * endereço; caso contrário, cria ou atualiza. `null` se não existe cliente
   * desse tipo (o tipo não muda na edição).
   */
  update(organizationId: string, id: string, data: CustomerInput, actorId: string) {
    const { address } = data;
    return this.prisma.$transaction(async (tx) => {
      const customer = await nullIfNotFound(
        tx.customer.update({
          where: { id, type: data.type, ...activeCustomer(organizationId) },
          data: {
            ...customerData(data),
            updatedBy: actorId,
            address: address
              ? {
                  upsert: {
                    create: { ...address, createdBy: actorId, updatedBy: actorId },
                    update: { ...address, updatedBy: actorId },
                  },
                }
              : undefined,
          },
          select: { id: true },
        }),
      );
      if (customer && !address) await tx.customerAddress.deleteMany({ where: { customerId: id } });
      return customer?.id ?? null;
    });
  }

  /** Exclusão lógica: o cliente some das telas, e o documento fica livre para novo cadastro. */
  softDelete(organizationId: string, id: string, actorId: string) {
    return nullIfNotFound(
      this.prisma.customer.update({
        where: { id, ...activeCustomer(organizationId) },
        data: { deletedAt: new Date(), deletedBy: actorId },
        select: { id: true },
      }),
    );
  }

  /**
   * Nomes dos autores para exibir a autoria. Inclui contas excluídas logicamente,
   * que continuam no banco. Ids sem conta ficam de fora.
   */
  async findUserNames(ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, name: true },
    });
    return new Map(users.map((user) => [user.id, user.name]));
  }
}
