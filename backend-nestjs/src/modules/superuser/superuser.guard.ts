import { ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { isSuperuser } from './superuser-access.js';

/**
 * Exige sessão válida de superusuário. A sessão é lida do banco a cada
 * requisição (sem cache de cookie), então revogar o papel vale na seguinte.
 */
@Injectable()
export class SuperuserGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const session = await this.authService.getSession(request.headers, response);
    if (!session) throw new UnauthorizedException('Sessão ausente ou expirada.');
    if (!isSuperuser(session.user)) {
      throw new ForbiddenException('Acesso restrito a superusuários.');
    }
    request.authSession = session;
    return true;
  }
}
