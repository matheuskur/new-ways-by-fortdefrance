import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '../../config/env.js';
import { DatabaseModule } from '../database.module.js';
import { InitialSeedService } from './initial-seed.service.js';
import { SuperuserRolesModule } from '../../../modules/superuser/superuser-roles.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      skipProcessEnv: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    SuperuserRolesModule,
  ],
  providers: [InitialSeedService],
})
export class SeedsModule {}
