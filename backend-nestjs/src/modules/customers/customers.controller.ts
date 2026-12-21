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
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { Session } from '../auth/session.decorator.js';
import type { AuthSession } from '../auth/auth.factory.js';
import { CustomersService } from './customers.service.js';
import {
  customerIdParamsSchema,
  customerInputSchema,
  customerListQuerySchema,
  customerListResponseSchema,
  customerResponseSchema,
} from './dto/customers.dto.js';
import type { CustomerIdParams, CustomerInput, CustomerListQuery } from './dto/customers.dto.js';

const documentTaken =
  'CPF ou CNPJ já cadastrado nesta empresa (`CUSTOMER_DOCUMENT_TAKEN`, com `customerId`).';

// Todas as rotas usam `Cache-Control: private, no-store`: as respostas têm dados pessoais.
@ApiTags('Clientes')
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller('customers')
export class CustomersController {
  constructor(@Inject(CustomersService) private readonly service: CustomersService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ standardSchema: customerListResponseSchema })
  list(
    @Query({ schema: customerListQuerySchema }) query: CustomerListQuery,
    @Session() session: AuthSession,
  ) {
    return this.service.list(session, query);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ standardSchema: customerResponseSchema })
  @ApiNotFoundResponse({ description: 'Cliente não encontrado nesta empresa.' })
  findOne(
    @Param({ schema: customerIdParamsSchema }) params: CustomerIdParams,
    @Session() session: AuthSession,
  ) {
    return this.service.findOne(params.id, session);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ standardSchema: customerResponseSchema })
  @ApiConflictResponse({ description: documentTaken })
  create(
    @Body({ schema: customerInputSchema }) body: CustomerInput,
    @Session() session: AuthSession,
  ) {
    return this.service.create(body, session);
  }

  @Patch(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ standardSchema: customerResponseSchema })
  @ApiNotFoundResponse({ description: 'Cliente não encontrado nesta empresa.' })
  @ApiConflictResponse({ description: documentTaken })
  @ApiBadRequestResponse({ description: 'Troca de tipo do cliente (`CUSTOMER_TYPE_CHANGE`).' })
  update(
    @Param({ schema: customerIdParamsSchema }) params: CustomerIdParams,
    @Body({ schema: customerInputSchema }) body: CustomerInput,
    @Session() session: AuthSession,
  ) {
    return this.service.update(params.id, body, session);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Cliente excluído (exclusão lógica).' })
  @ApiNotFoundResponse({ description: 'Cliente não encontrado nesta empresa.' })
  remove(
    @Param({ schema: customerIdParamsSchema }) params: CustomerIdParams,
    @Session() session: AuthSession,
  ) {
    return this.service.remove(params.id, session);
  }
}
