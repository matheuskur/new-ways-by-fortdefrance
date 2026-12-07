import { Inject, Injectable } from '@nestjs/common';
import { SuperuserRepository } from './superuser.repository.js';
import {
  USERS_PAGE_SIZE,
  userListResponseSchema,
  type UserListQuery,
} from './dto/superuser.dto.js';

@Injectable()
export class SuperuserUsersService {
  constructor(@Inject(SuperuserRepository) private readonly repository: SuperuserRepository) {}

  async list({ search, page }: UserListQuery) {
    const { users, memberships, total } = await this.repository.listUsers(
      search,
      page,
      USERS_PAGE_SIZE,
    );
    return userListResponseSchema.parse({
      users: users.map(({ role, createdAt, ...row }) => ({
        ...row,
        // Indica o papel gravado; o selo mostra "pendente" quando falta confirmar o e-mail.
        isSuperuser: role === 'superuser',
        createdAt: createdAt.toISOString(),
        memberships: memberships
          .filter((membership) => membership.userId === row.id)
          .map(({ organizationId, organizationName, role: memberRole }) => ({
            organizationId,
            organizationName,
            role: memberRole,
          })),
      })),
      total,
      page,
      pageSize: USERS_PAGE_SIZE,
    });
  }
}
