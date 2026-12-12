import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { UserImagesModule } from './modules/user-images/user-images.module.js';
import { ImagesModule } from './modules/images/images.module.js';
import { validateEnv } from './shared/config/env.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { OrganizationModule } from './modules/organization/organization.module.js';
import { EmailModule } from './shared/email/email.module.js';
import { CardFeesModule } from './modules/card-fees/card-fees.module.js';
import { SuperuserModule } from './modules/superuser/superuser.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      skipProcessEnv: true,
      validate: validateEnv,
    }),
    ImagesModule,
    UserImagesModule,
    AuthModule,
    OrganizationModule,
    EmailModule,
    CardFeesModule,
    SuperuserModule,
    CustomersModule,
  ],
  providers: [{ provide: APP_PIPE, useClass: StandardSchemaValidationPipe }],
})
export class AppModule {}
