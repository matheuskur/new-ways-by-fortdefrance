import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma, UserImage } from '../../generated/prisma/client.js';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { nullIfNotFound } from '../../shared/database/prisma-errors.js';
import { escapeLike } from '../../shared/database/search.js';
import { TRANSACTION_TIMEOUT_MS } from '../../shared/database/transactions.js';
import type { PrismaTransaction } from '../../shared/database/transactions.js';
import { userImageKey } from '../../shared/storage/image-keys.js';

/** Foto pessoal com a chave do objeto no S3. */
export type StoredUserImage = UserImage & { key: string };

function withKey(image: UserImage): StoredUserImage {
  return { ...image, key: userImageKey(image) };
}

/**
 * Outras fotos que apontam para o mesmo objeto do S3. Só acontece com fotos
 * importadas: `importedKey` igual, ou igual à chave derivada de outra foto.
 */
function sameObject(image: StoredUserImage): Prisma.UserImageWhereInput {
  const derived = image.key.match(/^user-image\/([^/]+)\/([^/]+)$/);
  const derivedId = z.uuid().safeParse(derived?.[2]);
  return {
    id: { not: image.id },
    OR: [
      { importedKey: image.key },
      ...(derived && derivedId.success
        ? [{ importedKey: null, userId: derived[1], id: derivedId.data }]
        : []),
    ],
  };
}

@Injectable()
export class UserImagesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(userId: string) {
    return withKey(await this.prisma.userImage.create({ data: { userId } }));
  }

  async markReady(userId: string, id: string, metadata: { contentType: string; size: number }) {
    const image = await nullIfNotFound(
      this.prisma.userImage.update({
        where: { id, userId },
        data: { status: 'ready', ...metadata },
      }),
    );
    return image && withKey(image);
  }

  async findById(userId: string, id: string) {
    const image = await this.prisma.userImage.findFirst({ where: { id, userId } });
    return image && withKey(image);
  }

  /** Executa `action` com a foto bloqueada, para ela não ser apagada no meio. */
  withImage<T>(userId: string, id: string, action: (image: StoredUserImage | null) => Promise<T>) {
    return this.prisma.$transaction(async (tx) => action(await this.lockImage(tx, userId, id)), {
      timeout: TRANSACTION_TIMEOUT_MS,
    });
  }

  findCleanupCandidates(userId: string, cutoff: Date) {
    return this.prisma.userImage.findMany({
      where: { userId, createdAt: { lt: cutoff } },
      select: { id: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  /**
   * Apaga a foto se nenhum perfil a usa. O objeto no S3 só é removido se
   * nenhuma outra foto apontar para ele. Com `cutoff`, só apaga fotos mais antigas.
   */
  deleteUnreferenced(
    userId: string,
    id: string,
    removeObject: (key: string) => Promise<void>,
    cutoff?: Date,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const image = await this.lockImage(tx, userId, id);
        if (!image || (cutoff && image.createdAt >= cutoff)) return false;
        // Preserva fotos usadas por qualquer usuário, inclusive URLs com hosts antigos.
        const key = escapeLike(image.key);
        const reference = await tx.user.findFirst({
          where: {
            OR: [
              { image: image.key },
              { image: { endsWith: `/user-images/${image.id}` } },
              { image: { endsWith: `/${key}` } },
              { image: { contains: `/${key}?` } },
            ],
          },
          select: { id: true },
        });
        if (reference) return false;
        const shared = await tx.userImage.findFirst({
          where: sameObject(image),
          select: { id: true },
        });
        if (!shared) await removeObject(image.key);
        await tx.userImage.delete({ where: { id: image.id } });
        return true;
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
  }

  /**
   * Bloqueia a foto até o fim da transação. Um UPDATE que não altera nada tem o
   * mesmo efeito de `SELECT ... FOR UPDATE`: anexar a foto ao perfil e apagá-la
   * como órfã nunca acontecem ao mesmo tempo. Devolve `null` se ela não existe.
   */
  private async lockImage(tx: PrismaTransaction, userId: string, id: string) {
    const image = await nullIfNotFound(
      tx.userImage.update({ where: { id, userId }, data: { userId } }),
    );
    return image && withKey(image);
  }
}
