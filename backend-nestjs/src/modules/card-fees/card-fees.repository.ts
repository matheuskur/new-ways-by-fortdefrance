import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { nullIfNotFound } from '../../shared/database/prisma-errors.js';
import { runSerializable } from '../../shared/database/transactions.js';
import { taxRateSchema } from './dto/card-fees.dto.js';
import type { BrandInput, ProviderInput } from './dto/card-fees.dto.js';

const ratesSchema = z.array(taxRateSchema);

/** `rates` é JSON no banco: o formato é conferido a cada leitura. */
function withRates<T extends { rates: Prisma.JsonValue }>(brand: T) {
  return { ...brand, rates: ratesSchema.parse(brand.rates) };
}

@Injectable()
export class CardFeesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Bandeiras da empresa com o provedor, na ordem da calculadora. */
  async findAll(organizationId: string) {
    const brands = await this.prisma.taxBrand.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        channel: true,
        logo: true,
        rates: true,
        provider: { select: { id: true, name: true, logo: true } },
      },
      orderBy: [
        { provider: { name: 'asc' } },
        { provider: { id: 'asc' } },
        { displayOrder: 'asc' },
        { name: 'asc' },
        { id: 'asc' },
      ],
    });
    return brands.map(withRates);
  }

  listProviders(organizationId: string) {
    return this.prisma.taxProvider.findMany({
      where: { organizationId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  findProvider(organizationId: string, id: string) {
    return this.prisma.taxProvider.findFirst({ where: { id, organizationId } });
  }

  /** Cria o provedor ou, com `id`, edita; `null` se o provedor não é da empresa. */
  saveProvider(organizationId: string, data: ProviderInput, actorId: string, id?: string) {
    if (id) {
      return nullIfNotFound(
        this.prisma.taxProvider.update({
          where: { id, organizationId },
          data: { ...data, updatedBy: actorId },
        }),
      );
    }
    return this.prisma.taxProvider.create({
      data: { ...data, organizationId, createdBy: actorId, updatedBy: actorId },
    });
  }

  async listBrands(organizationId: string) {
    const brands = await this.prisma.taxBrand.findMany({
      where: { organizationId },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
    return brands.map(withRates);
  }

  /** Cria a bandeira ou, com `id`, edita; `null` se a bandeira não é da empresa. */
  async saveBrand(organizationId: string, data: BrandInput, actorId: string, id?: string) {
    const brand = id
      ? await nullIfNotFound(
          this.prisma.taxBrand.update({
            where: { id, organizationId },
            data: { ...data, updatedBy: actorId },
          }),
        )
      : await this.prisma.taxBrand.create({
          data: { ...data, organizationId, createdBy: actorId, updatedBy: actorId },
        });
    return brand && withRates(brand);
  }

  /**
   * Grava a ordem das bandeiras do provedor. `stale` quando a lista enviada não
   * é exatamente a lista atual (outra pessoa incluiu ou removeu uma bandeira).
   */
  reorderBrands(organizationId: string, providerId: string, brandIds: string[], actorId: string) {
    return runSerializable(this.prisma, async (tx) => {
      const provider = await tx.taxProvider.findFirst({
        where: { id: providerId, organizationId },
        select: { id: true },
      });
      if (!provider) return 'not-found' as const;

      const brands = await tx.taxBrand.findMany({
        where: { organizationId, providerId },
        select: { id: true },
      });
      const ids = new Set(brandIds);
      if (brands.length !== brandIds.length || brands.some((brand) => !ids.has(brand.id)))
        return 'stale' as const;

      for (const [displayOrder, id] of brandIds.entries()) {
        await tx.taxBrand.update({
          where: { id, organizationId },
          data: { displayOrder, updatedBy: actorId },
        });
      }
      return 'ok' as const;
    });
  }

  /**
   * Nomes dos autores para exibir a autoria. Inclui contas excluídas logicamente,
   * que continuam no banco. Ids sem conta (autoria sem chave estrangeira) ficam de fora.
   */
  async findUserNames(ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, name: true },
    });
    return new Map(users.map((user) => [user.id, user.name]));
  }

  async hasProviderBrands(organizationId: string, providerId: string) {
    const brand = await this.prisma.taxBrand.findFirst({
      where: { organizationId, providerId },
      select: { id: true },
    });
    return brand !== null;
  }

  removeProvider(organizationId: string, id: string) {
    return nullIfNotFound(
      this.prisma.taxProvider.delete({ where: { id, organizationId }, select: { id: true } }),
    );
  }

  removeBrand(organizationId: string, id: string) {
    return nullIfNotFound(
      this.prisma.taxBrand.delete({ where: { id, organizationId }, select: { id: true } }),
    );
  }
}
