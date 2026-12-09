import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

/** Erros previsíveis da área do superusuário, com código estável para o frontend. */
export const superuserErrors = {
  userNotFound: () =>
    new NotFoundException({
      statusCode: 404,
      code: 'USER_NOT_FOUND',
      message: 'Nenhuma conta encontrada com este e-mail.',
    }),
  userNotVerified: () =>
    new BadRequestException({
      statusCode: 400,
      code: 'USER_NOT_VERIFIED',
      message: 'A conta ainda não confirmou o e-mail.',
    }),
  organizationNotFound: () =>
    new NotFoundException({
      statusCode: 404,
      code: 'ORGANIZATION_NOT_FOUND',
      message: 'Empresa não encontrada.',
    }),
  organizationSlugTaken: () =>
    new ConflictException({
      statusCode: 409,
      code: 'ORGANIZATION_SLUG_TAKEN',
      message: 'Já existe uma empresa com este código.',
    }),
  memberNotFound: () =>
    new NotFoundException({
      statusCode: 404,
      code: 'MEMBER_NOT_FOUND',
      message: 'Membro não encontrado nesta empresa.',
    }),
  alreadyMember: () =>
    new ConflictException({
      statusCode: 409,
      code: 'ALREADY_MEMBER',
      message: 'Esta conta já faz parte da empresa.',
    }),
  membershipLimit: () =>
    new ConflictException({
      statusCode: 409,
      code: 'MEMBERSHIP_LIMIT_REACHED',
      message: 'A empresa atingiu o limite de membros.',
    }),
  lastOwner: () =>
    new ConflictException({
      statusCode: 409,
      code: 'LAST_OWNER',
      message: 'A empresa precisa de ao menos um proprietário.',
    }),
  selfRevoke: () =>
    new ForbiddenException({
      statusCode: 403,
      code: 'SUPERUSER_SELF_REVOKE',
      message: 'Você não pode remover o seu próprio acesso de superusuário.',
    }),
  userDeleted: () =>
    new ConflictException({
      statusCode: 409,
      code: 'USER_DELETED',
      message: 'Esta conta foi excluída. Restaure-a antes de usá-la.',
    }),
  userAlreadyDeleted: () =>
    new ConflictException({
      statusCode: 409,
      code: 'USER_ALREADY_DELETED',
      message: 'Esta conta já está excluída.',
    }),
  userNotDeleted: () =>
    new ConflictException({
      statusCode: 409,
      code: 'USER_NOT_DELETED',
      message: 'Esta conta não está excluída.',
    }),
  selfDelete: () =>
    new ForbiddenException({
      statusCode: 403,
      code: 'SELF_DELETE',
      message: 'Você não pode excluir a sua própria conta por aqui.',
    }),
  soleOwner: (organizations: string[]) =>
    new ConflictException({
      statusCode: 409,
      code: 'LAST_OWNER',
      message: `Esta conta é a única proprietária de: ${organizations.join(', ')}. Defina outro proprietário antes de excluí-la.`,
    }),
  lastSuperuser: () =>
    new ConflictException({
      statusCode: 409,
      code: 'LAST_SUPERUSER',
      message: 'O sistema precisa de ao menos um superusuário.',
    }),
};
