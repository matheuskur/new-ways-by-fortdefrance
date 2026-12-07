import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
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
import { SuperuserOrganizationsService } from './superuser-organizations.service.js';
import {
  addMemberSchema,
  createOrganizationSchema,
  memberParamsSchema,
  organizationDetailSchema,
  organizationIdParamsSchema,
  organizationListQuerySchema,
  organizationListResponseSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
} from './dto/superuser.dto.js';
import type {
  AddMemberInput,
  CreateOrganizationInput,
  MemberParams,
  OrganizationIdParams,
  OrganizationListQuery,
  UpdateMemberRoleInput,
  UpdateOrganizationInput,
} from './dto/superuser.dto.js';

@ApiTags('Superusuário')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Sessão ausente ou expirada.' })
@ApiForbiddenResponse({ description: 'Acesso restrito a superusuários.' })
@UseGuards(SuperuserGuard)
@Controller('superuser/organizations')
export class SuperuserOrganizationsController {
  constructor(
    @Inject(SuperuserOrganizationsService)
    private readonly service: SuperuserOrganizationsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Listar todas as empresas' })
  @ApiOkResponse({ standardSchema: organizationListResponseSchema })
  list(@Query({ schema: organizationListQuerySchema }) query: OrganizationListQuery) {
    return this.service.list(query.search);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Detalhar uma empresa e seus membros' })
  @ApiOkResponse({ standardSchema: organizationDetailSchema })
  detail(@Param({ schema: organizationIdParamsSchema }) params: OrganizationIdParams) {
    return this.service.detail(params.id);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Criar uma empresa com o proprietário' })
  @ApiCreatedResponse({ standardSchema: organizationDetailSchema })
  @ApiConflictResponse({ description: 'Código de empresa em uso.' })
  create(
    @Body({ schema: createOrganizationSchema }) body: CreateOrganizationInput,
    @Session() session: AuthSession,
  ) {
    return this.service.create(body, session);
  }

  @Patch(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Editar os dados de uma empresa' })
  @ApiOkResponse({ standardSchema: organizationDetailSchema })
  update(
    @Param({ schema: organizationIdParamsSchema }) params: OrganizationIdParams,
    @Body({ schema: updateOrganizationSchema }) body: UpdateOrganizationInput,
    @Session() session: AuthSession,
  ) {
    return this.service.update(params.id, body, session);
  }

  @Post(':id/members')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Adicionar uma conta confirmada à empresa' })
  @ApiCreatedResponse({ standardSchema: organizationDetailSchema })
  @ApiConflictResponse({ description: 'A conta já é membro ou a empresa atingiu o limite.' })
  addMember(
    @Param({ schema: organizationIdParamsSchema }) params: OrganizationIdParams,
    @Body({ schema: addMemberSchema }) body: AddMemberInput,
    @Session() session: AuthSession,
  ) {
    return this.service.addMember(params.id, body, session);
  }

  @Patch(':id/members/:memberId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Alterar o cargo de um membro' })
  @ApiOkResponse({ standardSchema: organizationDetailSchema })
  @ApiConflictResponse({ description: 'A empresa ficaria sem proprietário.' })
  changeMemberRole(
    @Param({ schema: memberParamsSchema }) params: MemberParams,
    @Body({ schema: updateMemberRoleSchema }) body: UpdateMemberRoleInput,
    @Session() session: AuthSession,
  ) {
    return this.service.changeMemberRole(params.id, params.memberId, body.role, session);
  }

  @Delete(':id/members/:memberId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remover um membro da empresa' })
  @ApiNoContentResponse({ description: 'Membro removido.' })
  @ApiConflictResponse({ description: 'A empresa ficaria sem proprietário.' })
  removeMember(
    @Param({ schema: memberParamsSchema }) params: MemberParams,
    @Session() session: AuthSession,
  ) {
    return this.service.removeMember(params.id, params.memberId, session);
  }
}
