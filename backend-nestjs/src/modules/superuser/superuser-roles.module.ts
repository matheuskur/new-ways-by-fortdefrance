import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../shared/database/database.module.js';
import { EmailModule } from '../../shared/email/email.module.js';
import { SuperuserEmailsService } from './superuser-emails.service.js';
import { SuperuserRepository } from './superuser.repository.js';
import { SuperuserRolesService } from './superuser-roles.service.js';

/** Regra de papéis sem HTTP, compartilhada pela API, pela linha de comando e pelo seed. */
@Module({
  imports: [DatabaseModule, EmailModule],
  providers: [SuperuserRepository, SuperuserEmailsService, SuperuserRolesService],
  exports: [SuperuserRepository, SuperuserEmailsService, SuperuserRolesService],
})
export class SuperuserRolesModule {}
