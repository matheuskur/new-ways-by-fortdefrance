import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import type { Response } from 'express';
import type { Environment } from '../../shared/config/env.js';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { AuthEmailsService } from './auth-emails.service.js';
import { createAuth } from './auth.factory.js';
import type { Auth } from './auth.factory.js';

@Injectable()
export class AuthService {
  readonly auth: Auth;

  constructor(
    @Inject(ConfigService) config: ConfigService<Environment, true>,
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(AuthEmailsService) emails: AuthEmailsService,
  ) {
    this.auth = createAuth(config, prisma, emails);
  }

  async getSession(headers: IncomingHttpHeaders, response: Response) {
    const result = await this.auth.api.getSession({
      headers: fromNodeHeaders(headers),
      query: { disableCookieCache: true },
      returnHeaders: true,
    });
    for (const cookie of result.headers.getSetCookie()) {
      response.append('Set-Cookie', cookie);
    }
    return result.response;
  }
}
