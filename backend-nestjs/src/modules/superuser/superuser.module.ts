import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SuperuserGuard } from './superuser.guard.js';
import { SuperuserOrganizationsController } from './superuser-organizations.controller.js';
import { SuperuserOrganizationsService } from './superuser-organizations.service.js';
import { SuperuserRolesModule } from './superuser-roles.module.js';
import { SuperuserUsersController } from './superuser-users.controller.js';
import { SuperuserUsersService } from './superuser-users.service.js';

@Module({
  imports: [AuthModule, SuperuserRolesModule],
  providers: [SuperuserGuard, SuperuserOrganizationsService, SuperuserUsersService],
  controllers: [SuperuserOrganizationsController, SuperuserUsersController],
})
export class SuperuserModule {}
