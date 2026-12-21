import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

/** Erros previsíveis do cadastro de clientes, com código estável para o frontend. */
export const customerErrors = {
  notFound: () =>
    new NotFoundException({
      statusCode: 404,
      code: 'CUSTOMER_NOT_FOUND',
      message: 'Cliente não encontrado nesta empresa.',
    }),
  /** `customerId` aponta o cadastro existente, para a tela oferecer abri-lo. */
  documentTaken: (customerId: string | null) =>
    new ConflictException({
      statusCode: 409,
      code: 'CUSTOMER_DOCUMENT_TAKEN',
      message: 'Já existe um cliente com este CPF/CNPJ nesta empresa.',
      customerId,
    }),
  /** Trocar pessoa física por jurídica é um cadastro novo: o documento muda de natureza. */
  typeChange: () =>
    new BadRequestException({
      statusCode: 400,
      code: 'CUSTOMER_TYPE_CHANGE',
      message: 'O tipo do cliente (pessoa física ou jurídica) não pode ser alterado.',
    }),
};
