import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import type { Environment } from '../config/env.js';
import { PrismaClient } from '../../generated/prisma/client.js';

/**
 * Cliente do banco. Só os repositórios (e os seeds) montam consultas com ele;
 * o Better Auth o recebe pelo adaptador Prisma.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(ConfigService) config: ConfigService<Environment, true>) {
    super({
      adapter: new PrismaPg({ connectionString: config.get('DATABASE_URL', { infer: true }) }),
      // Mensagens curtas, sem o trecho da consulta com os valores enviados.
      errorFormat: 'minimal',
    });
  }

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
