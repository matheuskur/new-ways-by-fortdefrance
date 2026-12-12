import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hashPassword } from 'better-auth/crypto';
import { randomUUID } from 'node:crypto';
import { initialSeedSchema } from '../../config/env.js';
import type { Environment } from '../../config/env.js';
import { PrismaService } from '../prisma.service.js';
import { runSerializable } from '../transactions.js';

/** Papel do usuário inicial: acrescenta `owner` sem tirar outros papéis. */
function initialRole(current: string, wanted: 'owner' | 'member') {
  if (wanted === 'member') return 'member';
  const roles = current.split(',').map((role) => role.trim());
  return roles.includes('owner') ? current : [...roles, 'owner'].join(',');
}

@Injectable()
export class InitialSeedService {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<Environment, true>,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  /** Cria o usuário, as empresas e os vínculos iniciais. Devolve se algo mudou. */
  async run(): Promise<boolean> {
    const initial = initialSeedSchema.parse({
      INITIAL_USER_NAME: this.config.get('INITIAL_USER_NAME', { infer: true }),
      INITIAL_USER_EMAIL: this.config.get('INITIAL_USER_EMAIL', { infer: true }),
      INITIAL_USER_PASSWORD: this.config.get('INITIAL_USER_PASSWORD', { infer: true }),
      INITIAL_ORGANIZATION_NAME: this.config.get('INITIAL_ORGANIZATION_NAME', { infer: true }),
      INITIAL_ORGANIZATION_SLUG: this.config.get('INITIAL_ORGANIZATION_SLUG', { infer: true }),
    });
    const organizations = [
      {
        name: initial.INITIAL_ORGANIZATION_NAME,
        slug: initial.INITIAL_ORGANIZATION_SLUG,
        role: 'owner' as const,
      },
      { name: 'Outra Empresa', slug: 'outra-empresa', role: 'member' as const },
    ];
    if (organizations[0]!.slug === organizations[1]!.slug) {
      throw new Error('A empresa inicial deve ter um slug diferente de outra-empresa.');
    }
    const password = await hashPassword(initial.INITIAL_USER_PASSWORD);

    // Serializable: seeds simultâneos não duplicam conta, empresas nem vínculos.
    return runSerializable(this.prisma, async (tx) => {
      let changed = false;

      // Conta existente é preservada, inclusive a senha.
      let initialUser = await tx.user.findUnique({
        where: { email: initial.INITIAL_USER_EMAIL },
        select: { id: true },
      });
      if (!initialUser) {
        const id = randomUUID();
        initialUser = await tx.user.create({
          data: {
            id,
            name: initial.INITIAL_USER_NAME,
            email: initial.INITIAL_USER_EMAIL,
            accounts: {
              create: { id: randomUUID(), accountId: id, providerId: 'credential', password },
            },
          },
          select: { id: true },
        });
        changed = true;
      }

      for (const seed of organizations) {
        let company = await tx.organization.findUnique({
          where: { slug: seed.slug },
          select: { id: true },
        });
        if (!company) {
          company = await tx.organization.create({
            data: { id: randomUUID(), name: seed.name, slug: seed.slug, createdAt: new Date() },
            select: { id: true },
          });
          changed = true;
        }

        const membership = await tx.member.findFirst({
          where: { organizationId: company.id, userId: initialUser.id },
          select: { id: true, role: true },
        });
        if (!membership) {
          await tx.member.create({
            data: {
              id: randomUUID(),
              organizationId: company.id,
              userId: initialUser.id,
              role: seed.role,
              createdAt: new Date(),
            },
          });
          changed = true;
          continue;
        }

        const role = initialRole(membership.role, seed.role);
        if (role !== membership.role) {
          await tx.member.update({ where: { id: membership.id }, data: { role } });
          changed = true;
        }
      }
      return changed;
    });
  }
}
