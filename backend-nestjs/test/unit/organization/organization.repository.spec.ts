import { beforeEach, describe, expect, it } from 'vitest';
import { OrganizationRepository } from '../../../src/modules/organization/organization.repository.js';
import { createPrismaMock } from '../prisma-mock.js';

describe('OrganizationRepository', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let repository: OrganizationRepository;

  beforeEach(() => {
    mock = createPrismaMock();
    repository = new OrganizationRepository(mock.service);
  });

  it('lista as empresas do usuário com o papel, em uma consulta filtrada por ele', async () => {
    mock.prisma.member.findMany.mockResolvedValue([
      { role: 'owner', organization: { id: 'o1', name: 'Matriz', slug: 'matriz' } },
    ]);

    await expect(repository.findAllForUser('u1')).resolves.toEqual([
      { id: 'o1', name: 'Matriz', slug: 'matriz', role: 'owner' },
    ]);
    expect(mock.prisma.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
  });

  it('busca o vínculo pela empresa e pelo usuário', async () => {
    await expect(repository.findMembership('o1', 'u1')).resolves.toBeNull();
    expect(mock.prisma.member.findFirst).toHaveBeenCalledWith({
      where: { organizationId: 'o1', userId: 'u1' },
    });
  });
});
