import type { PrismaService } from '../prisma.service.js';
import { runSerializable } from '../transactions.js';
import { initialTaxBrands, initialTaxProvider } from './card-fees.data.js';

/**
 * Cria o provedor e as bandeiras iniciais da empresa. Pode ser repetido: as
 * bandeiras são reconhecidas pelo nome e as existentes ficam como estão.
 * Devolve quantas bandeiras foram criadas.
 */
export function seedCardFees(prisma: PrismaService, organizationId: string): Promise<number> {
  return runSerializable(prisma, async (tx) => {
    const provider = await tx.taxProvider.upsert({
      where: { organizationId_name: { organizationId, name: initialTaxProvider.name } },
      create: { ...initialTaxProvider, organizationId },
      update: {},
      select: { id: true, logo: true },
    });
    // Completa o logo de um provedor existente sem substituir um logo já cadastrado.
    if (provider.logo === null) {
      await tx.taxProvider.update({
        where: { id: provider.id },
        data: { logo: initialTaxProvider.logo },
      });
    }

    const existing = await tx.taxBrand.findMany({
      where: { organizationId, providerId: provider.id },
      select: { name: true },
    });
    const names = new Set(existing.map((brand) => brand.name));
    const missing = initialTaxBrands.filter((brand) => !names.has(brand.name));
    if (!missing.length) return 0;

    await tx.taxBrand.createMany({
      data: missing.map(({ rates, ...brand }) => ({
        ...brand,
        organizationId,
        providerId: provider.id,
        rates: rates.map((ratePercent, index) => ({ installments: index + 1, ratePercent })),
      })),
    });
    return missing.length;
  });
}
