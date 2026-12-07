import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../src/modules/auth/auth.service.js';
import { isSuperuser } from '../../../src/modules/superuser/superuser-access.js';
import { SuperuserGuard } from '../../../src/modules/superuser/superuser.guard.js';
import { authSession } from '../../fixtures/auth.js';

const superuserSession = {
  ...authSession,
  user: { ...authSession.user, role: 'superuser', emailVerified: true },
};

describe('isSuperuser', () => {
  it('exige o papel gravado e o e-mail confirmado', () => {
    expect(isSuperuser({ role: 'superuser', emailVerified: true })).toBe(true);
    expect(isSuperuser({ role: 'superuser', emailVerified: false })).toBe(false);
    expect(isSuperuser({ role: 'user', emailVerified: true })).toBe(false);
    expect(isSuperuser({ role: null, emailVerified: true })).toBe(false);
  });
});

describe('SuperuserGuard', () => {
  const authService = { getSession: vi.fn() };
  const guard = new SuperuserGuard(authService as unknown as AuthService);
  const request: { headers: Record<string, string>; authSession?: unknown } = {
    headers: { cookie: 'test-cookie' },
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;

  beforeEach(() => {
    vi.resetAllMocks();
    request.authSession = undefined;
  });

  it('rejeita sessão ausente com 401', async () => {
    authService.getSession.mockResolvedValue(null);
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('rejeita usuário comum e superusuário sem e-mail confirmado com 403', async () => {
    authService.getSession.mockResolvedValue(authSession);
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    authService.getSession.mockResolvedValue({
      ...superuserSession,
      user: { ...superuserSession.user, emailVerified: false },
    });
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    expect(request.authSession).toBeUndefined();
  });

  it('libera o superusuário e reavalia o papel a cada requisição', async () => {
    authService.getSession.mockResolvedValueOnce(superuserSession);
    expect(await guard.canActivate(context)).toBe(true);
    expect(request.authSession).toBe(superuserSession);
    // Papel revogado no banco: a requisição seguinte já é recusada.
    authService.getSession.mockResolvedValueOnce({
      ...superuserSession,
      user: { ...superuserSession.user, role: 'user' },
    });
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });
});
