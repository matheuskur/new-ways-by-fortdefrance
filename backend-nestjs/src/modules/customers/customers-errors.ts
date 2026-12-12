import { ConflictException, NotFoundException } from '@nestjs/common';

/** Erros previsíveis do cadastro de clientes, com código estável para o frontend. */
export const customerErrors = {
  notFound: () =>
    new NotFoundException({
      statusCode: 404,
      code: 'CUSTOMER_NOT_FOUND',
      message: 'Cliente não encontrado nesta empresa.',
    }),
  /** `customerId` aponta o cadastro existente, para a tela oferecer abri-lo. */
  cpfTaken: (customerId: string | null) =>
    new ConflictException({
      statusCode: 409,
      code: 'CUSTOMER_CPF_TAKEN',
      message: 'Já existe um cliente com este CPF nesta empresa.',
      customerId,
    }),
};
