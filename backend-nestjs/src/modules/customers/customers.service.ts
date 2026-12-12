import { Inject, Injectable } from '@nestjs/common';
import type { AuthSession } from '../auth/auth.factory.js';
import { OrganizationAccessService } from '../organization/organization-access.service.js';
import { CustomersRepository } from './customers.repository.js';
import { customerErrors } from './customers-errors.js';
import { authorIds, toCustomerResponse } from './customers.mapper.js';
import { CUSTOMERS_PAGE_SIZE, customerListResponseSchema } from './dto/customers.dto.js';
import type { CustomerInput, CustomerListQuery } from './dto/customers.dto.js';

const CPF_UNIQUE_INDEX = 'customers_organization_cpf_key';

/**
 * Cadastro de clientes da empresa ativa. Qualquer membro busca, cadastra e edita;
 * só `owner` e `admin` excluem. Os dados pessoais não vão para logs nem auditoria.
 */
@Injectable()
export class CustomersService {
  constructor(
    @Inject(CustomersRepository) private readonly repository: CustomersRepository,
    @Inject(OrganizationAccessService) private readonly organizations: OrganizationAccessService,
  ) {}

  async list(session: AuthSession, { search, page }: CustomerListQuery) {
    const organizationId = await this.organizations.requireActiveOrganization(session);
    const { rows, total } = await this.repository.list(
      organizationId,
      search,
      page,
      CUSTOMERS_PAGE_SIZE,
    );
    return customerListResponseSchema.parse({
      customers: rows,
      total,
      page,
      pageSize: CUSTOMERS_PAGE_SIZE,
    });
  }

  async findOne(id: string, session: AuthSession) {
    const organizationId = await this.organizations.requireActiveOrganization(session);
    return this.read(organizationId, id);
  }

  async create(data: CustomerInput, session: AuthSession) {
    const organizationId = await this.organizations.requireActiveOrganization(session);
    const id = await this.write(organizationId, data.cpf, () =>
      this.repository.create(organizationId, data, session.user.id),
    );
    return this.read(organizationId, id);
  }

  async update(id: string, data: CustomerInput, session: AuthSession) {
    const organizationId = await this.organizations.requireActiveOrganization(session);
    const updated = await this.write(organizationId, data.cpf, () =>
      this.repository.update(organizationId, id, data, session.user.id),
    );
    if (!updated) throw customerErrors.notFound();
    return this.read(organizationId, updated);
  }

  async remove(id: string, session: AuthSession) {
    const organizationId = await this.organizations.requireManager(
      session,
      'Somente proprietários e administradores podem excluir clientes.',
    );
    const deleted = await this.repository.softDelete(organizationId, id, session.user.id);
    if (!deleted) throw customerErrors.notFound();
  }

  private async read(organizationId: string, id: string) {
    const row = await this.repository.findById(organizationId, id);
    if (!row) throw customerErrors.notFound();
    return toCustomerResponse(row, await this.repository.findUserNames(authorIds(row)));
  }

  /** Traduz a violação do CPF único (inclusive em corrida) para `CUSTOMER_CPF_TAKEN`. */
  private async write<T>(organizationId: string, cpf: string, operation: () => Promise<T>) {
    try {
      return await operation();
    } catch (error) {
      if (isCpfConflict(error)) {
        throw customerErrors.cpfTaken(
          (await this.repository.findIdByCpf(organizationId, cpf)) ?? null,
        );
      }
      throw error;
    }
  }
}

/** Violação (`23505`) do índice único parcial de CPF por empresa. */
function isCpfConflict(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  if (typeof cause !== 'object' || cause === null) return false;
  const { code, constraint } = cause as { code?: unknown; constraint?: unknown };
  return code === '23505' && constraint === CPF_UNIQUE_INDEX;
}
