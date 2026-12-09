import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthSession } from '../auth/auth.factory.js';
import { Session } from '../auth/session.decorator.js';
import { SuperuserGuard } from './superuser.guard.js';
import { SuperuserRolesService } from './superuser-roles.service.js';
import { SuperuserUsersService } from './superuser-users.service.js';
import {
  grantSuperuserSchema,
  superuserListResponseSchema,
  userIdParamsSchema,
  userListQuerySchema,
  userListResponseSchema,
} from './dto/superuser.dto.js';
import type { GrantSuperuserInput, UserIdParams, UserListQuery } from './dto/superuser.dto.js';

@ApiTags('Superusuário')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Sessão ausente ou expirada.' })
@ApiForbiddenResponse({ description: 'Acesso restrito a superusuários.' })
@UseGuards(SuperuserGuard)
@Controller('superuser')
export class SuperuserUsersController {
  constructor(
    @Inject(SuperuserUsersService) private readonly users: SuperuserUsersService,
    @Inject(SuperuserRolesService) private readonly roles: SuperuserRolesService,
  ) {}

  @Get('users')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Listar usuários com dados restritos' })
  @ApiOkResponse({ standardSchema: userListResponseSchema })
  listUsers(@Query({ schema: userListQuerySchema }) query: UserListQuery) {
    return this.users.list(query);
  }

  @Delete('users/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Excluir conta (exclusão lógica, restaurável)' })
  @ApiNoContentResponse({ description: 'Conta excluída e sessões encerradas.' })
  @ApiConflictResponse({
    description: 'Conta já excluída, única proprietária de empresa ou último superusuário.',
  })
  async deleteUser(
    @Param({ schema: userIdParamsSchema }) params: UserIdParams,
    @Session() session: AuthSession,
  ) {
    await this.users.softDelete(params.id, session);
  }

  @Post('users/:id/restore')
  @HttpCode(204)
  @ApiOperation({ summary: 'Restaurar conta excluída, sem o papel de superusuário' })
  @ApiNoContentResponse({ description: 'Conta restaurada.' })
  @ApiConflictResponse({ description: 'A conta não está excluída.' })
  async restoreUser(
    @Param({ schema: userIdParamsSchema }) params: UserIdParams,
    @Session() session: AuthSession,
  ) {
    await this.users.restore(params.id, session);
  }

  @Get('superusers')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Listar superusuários e a última concessão' })
  @ApiOkResponse({ standardSchema: superuserListResponseSchema })
  listSuperusers() {
    return this.roles.list();
  }

  @Put('superusers')
  @HttpCode(204)
  @ApiOperation({ summary: 'Conceder superusuário a uma conta confirmada' })
  @ApiNoContentResponse({ description: 'Conta é superusuária (concessão idempotente).' })
  async grant(
    @Body({ schema: grantSuperuserSchema }) body: GrantSuperuserInput,
    @Session() session: AuthSession,
  ) {
    await this.roles.grant(body.email, {
      kind: 'superuser',
      userId: session.user.id,
      email: session.user.email,
    });
  }

  @Delete('superusers/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revogar superusuário' })
  @ApiNoContentResponse({ description: 'Acesso de superusuário revogado.' })
  @ApiConflictResponse({ description: 'O sistema ficaria sem superusuário.' })
  async revoke(
    @Param({ schema: userIdParamsSchema }) params: UserIdParams,
    @Session() session: AuthSession,
  ) {
    await this.roles.revokeById(params.id, {
      kind: 'superuser',
      userId: session.user.id,
      email: session.user.email,
    });
  }
}
