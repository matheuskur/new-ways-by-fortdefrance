import type { ImageKey } from '../../shared/storage/image-keys.js';
import { Inject, Injectable } from '@nestjs/common';
import type { Image } from '../../generated/prisma/client.js';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { nullIfNotFound } from '../../shared/database/prisma-errors.js';
import { companyImageKey } from '../../shared/storage/image-keys.js';

/** Imagem de empresa com a chave do objeto no S3. */
export type StoredImage = Image & { key: string };

function withKey(image: Image): StoredImage {
  return { ...image, key: companyImageKey(image) };
}

@Injectable()
export class ImagesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(organizationId: string, prefix: ImageKey, actorId: string) {
    const image = await this.prisma.image.create({
      data: { organizationId, keyPrefix: prefix, createdBy: actorId },
    });
    return withKey(image);
  }

  async findById(organizationId: string, id: string) {
    const image = await this.prisma.image.findFirst({ where: { id, organizationId } });
    return image && withKey(image);
  }

  async markReady(
    organizationId: string,
    id: string,
    metadata: { contentType: string; size: number },
  ) {
    const image = await nullIfNotFound(
      this.prisma.image.update({
        where: { id, organizationId },
        data: { status: 'ready', ...metadata },
      }),
    );
    return image && withKey(image);
  }
}
