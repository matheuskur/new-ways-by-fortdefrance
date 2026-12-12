import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../shared/database/prisma.service.js';
import type { OrganizationListDto } from './dto/organizations.dto.js';

@Injectable()
export class OrganizationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findAllForUser(userId: string): Promise<OrganizationListDto> {
    const memberships = await this.prisma.member.findMany({
      where: { userId },
      select: { role: true, organization: { select: { id: true, name: true, slug: true } } },
      orderBy: [{ organization: { name: 'asc' } }, { organization: { id: 'asc' } }],
    });
    return memberships.map(({ role, organization }) => ({ ...organization, role }));
  }

  findMembership(organizationId: string, userId: string) {
    return this.prisma.member.findFirst({ where: { organizationId, userId } });
  }
}
