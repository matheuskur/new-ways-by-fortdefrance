import type { ConfigService } from '@nestjs/config';
import { inject } from 'vitest';
import type { Environment } from '../../src/shared/config/env.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';

/** PrismaService ligado ao banco do Testcontainers. */
export function createTestPrisma() {
  const config = { get: () => inject('databaseUrl') } as unknown as ConfigService<
    Environment,
    true
  >;
  return new PrismaService(config);
}

/** Apaga todos os registros, dos dependentes para os referenciados. */
export async function clearDatabase(prisma: PrismaService) {
  await prisma.$transaction([
    prisma.customerAddress.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.taxBrand.deleteMany(),
    prisma.taxProvider.deleteMany(),
    prisma.image.deleteMany(),
    prisma.userImage.deleteMany(),
    prisma.superuserAuditLog.deleteMany(),
    prisma.invitation.deleteMany(),
    prisma.member.deleteMany(),
    prisma.session.deleteMany(),
    prisma.account.deleteMany(),
    prisma.verification.deleteMany(),
    prisma.organization.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

let sequence = 0;

/** Usuário e empresa mínimos, com ids únicos por chamada. */
export async function createUserAndOrganization(prisma: PrismaService) {
  sequence += 1;
  const user = await prisma.user.create({
    data: { id: `user-${sequence}`, name: `Pessoa ${sequence}`, email: `p${sequence}@example.com` },
  });
  const organization = await prisma.organization.create({
    data: {
      id: `org-${sequence}`,
      name: `Empresa ${sequence}`,
      slug: `empresa-${sequence}`,
      createdAt: new Date(),
    },
  });
  return { user, organization };
}
