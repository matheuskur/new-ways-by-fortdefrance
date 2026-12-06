import 'reflect-metadata';
import { readFile, writeFile } from 'node:fs/promises';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../src/shared/database/database.service.js';
import { StorageService } from '../../src/shared/storage/storage.service.js';
import { createOpenApiDocument } from '../../src/shared/config/documentation.js';
import { findUndeclaredResponses, serializeOpenApi } from '../fixtures/openapi.js';

// Contrato publicado para o frontend. Regenere com `pnpm openapi:export`.
const contractFile = new URL('../../openapi.json', import.meta.url);
const updating = process.env.OPENAPI_EXPORT === '1';

describe('Contrato OpenAPI', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  beforeAll(async () => {
    // A montagem não abre conexões; os valores só satisfazem a validação do ambiente.
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:postgres@localhost:5432/test');
    vi.stubEnv('S3_REGION', 'us-east-1');
    vi.stubEnv('S3_BUCKET', 'test-images');
    vi.stubEnv('FRONTEND_URL', 'http://localhost:3000');
    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:5000');
    vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-with-at-least-32-characters');
    const { AppModule } = await import('../../src/app.module.js');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({})
      .overrideProvider(StorageService)
      .useValue({})
      .compile();
    app = module.createNestApplication();
    document = createOpenApiDocument(app);
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('toda rota declara o schema da resposta de sucesso', () => {
    expect(findUndeclaredResponses(document)).toEqual([]);
  });

  it('openapi.json está atualizado', async () => {
    const generated = serializeOpenApi(document);
    if (updating) {
      await writeFile(contractFile, generated);
      return;
    }
    const committed = await readFile(contractFile, 'utf8').catch(() => '');
    expect(
      committed === generated,
      'openapi.json desatualizado: rode `pnpm openapi:export` e versione o arquivo.',
    ).toBe(true);
  });
});
