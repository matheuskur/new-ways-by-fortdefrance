import { Inject, Injectable } from '@nestjs/common';
import type { AuthSession } from '../auth/auth.factory.js';
import { OrganizationAccessService } from '../organization/organization-access.service.js';
import { isUniqueViolation } from '../../shared/database/prisma-errors.js';
import { CustomersRepository } from './customers.repository.js';
import { customerErrors } from './customers-errors.js';
import { authorIds, toCustomerResponse } from './customers.mapper.js';
import { CUSTOMERS_PAGE_SIZE, customerListResponseSchema } from './dto/customers.dto.js';
import type { CustomerInput, CustomerListQuery } from './dto/customers.dto.js';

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
    const id = await this.write(organizationId, data.document, () =>
      this.repository.create(organizationId, data, session.user.id),
    );
    return this.read(organizationId, id);
  }

  async update(id: string, data: CustomerInput, session: AuthSession) {
    const organizationId = await this.organizations.requireActiveOrganization(session);
    const updated = await this.write(organizationId, data.document, () =>
      this.repository.update(organizationId, id, data, session.user.id),
    );
    if (!updated) {
      const type = await this.repository.findType(organizationId, id);
      throw type ? customerErrors.typeChange() : customerErrors.notFound();
    }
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

  /** Traduz a violação do documento único (inclusive em corrida) para `CUSTOMER_DOCUMENT_TAKEN`. */
  private async write<T>(organizationId: string, document: string, operation: () => Promise<T>) {
    try {
      return await operation();
    } catch (error) {
      // A única restrição única de `customers` é o documento por empresa.
      if (isUniqueViolation(error, 'Customer')) {
        throw customerErrors.documentTaken(
          (await this.repository.findIdByDocument(organizationId, document)) ?? null,
        );
      }
      throw error;
    }
  }
}
