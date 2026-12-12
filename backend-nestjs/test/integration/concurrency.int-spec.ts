import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SuperuserRepository } from '../../src/modules/superuser/superuser.repository.js';
import { UserImagesRepository } from '../../src/modules/user-images/user-images.repository.js';
import { clearDatabase, createTestPrisma, createUserAndOrganization } from './database.js';

// Regras que precisam valer com operações simultâneas. Cada cenário roda várias
// rodadas para que as transações realmente se sobreponham.
const ROUNDS = 8;
const prisma = createTestPrisma();
const superusers = new SuperuserRepository(prisma);
const userImages = new UserImagesRepository(prisma);
afterAll(() => prisma.$disconnect());
beforeEach(() => clearDatabase(prisma));

describe('sempre resta um proprietário', () => {
  it('duas remoções simultâneas dos dois últimos proprietários: só uma acontece', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const { user: first, organization } = await createUserAndOrganization(prisma);
      const { user: second } = await createUserAndOrganization(prisma);
      const owners = await Promise.all(
        [first, second].map((user, index) =>
          prisma.member.create({
            data: {
              id: `m-${round}-${index}`,
              organizationId: organization.id,
              userId: user.id,
              role: 'owner',
              createdAt: new Date(),
            },
          }),
        ),
      );
      const audit = { actor: 'root', action: 'memberRemove' as const };

      const results = await Promise.all(
        owners.map((owner) => superusers.removeMember(organization.id, owner.id, audit)),
      );

      expect(results.map((result) => result.status).sort()).toEqual(['last-owner', 'ok']);
      await expect(
        prisma.member.count({ where: { organizationId: organization.id } }),
      ).resolves.toBe(1);
    }
  });
});

describe('sempre resta um superusuário', () => {
  it('duas revogações simultâneas dos dois últimos superusuários: só uma acontece', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      await clearDatabase(prisma);
      const { user: first } = await createUserAndOrganization(prisma);
      const { user: second } = await createUserAndOrganization(prisma);
      await prisma.user.updateMany({ data: { role: 'superuser' } });
      const audit = { actor: 'cli', action: 'superuserRevoke' as const };

      const results = await Promise.all(
        [first, second].map((user) => superusers.setRole(user.id, 'user', audit)),
      );

      expect(results.sort()).toEqual(['last-superuser', 'ok']);
      await expect(prisma.user.count({ where: { role: 'superuser' } })).resolves.toBe(1);
    }
  });
});

describe('fotos pessoais', () => {
  it('a limpeza espera o anexo terminar e não apaga a foto que acabou de ir para o perfil', async () => {
    const { user } = await createUserAndOrganization(prisma);
    const image = await userImages.create(user.id);
    const removeObject = vi.fn(async () => {});

    const attach = userImages.withImage(user.id, image.id, async () => {
      await sleep(300);
      // O Better Auth grava o perfil por outra conexão, fora desta transação.
      await prisma.user.update({
        where: { id: user.id },
        data: { image: `https://app.example.com/user-images/${image.id}` },
      });
    });
    await sleep(50);
    const cleanup = userImages.deleteUnreferenced(user.id, image.id, removeObject);

    await attach;
    await expect(cleanup).resolves.toBe(false);
    expect(removeObject).not.toHaveBeenCalled();
    await expect(prisma.userImage.count({ where: { id: image.id } })).resolves.toBe(1);
  });
});
