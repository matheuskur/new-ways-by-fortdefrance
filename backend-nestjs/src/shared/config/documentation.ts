import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { OpenAPIObject } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';

// Monta o documento OpenAPI das rotas Nest. É o contrato exportado para backend-nestjs/openapi.json.
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Backend NestJS')
    .setDescription('API com upload de imagens direto ao S3 por URLs pré-assinadas.')
    .setVersion('1.0.0')
    .addCookieAuth('better-auth.session_token')
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function setupDocumentation(app: INestApplication) {
  const document = createOpenApiDocument(app);
  SwaggerModule.setup('swagger', app, document, {
    jsonDocumentUrl: '/openapi.json',
  });
  app.use(
    '/docs',
    apiReference({
      sources: [
        { url: '/openapi.json', title: 'API' },
        {
          url: '/api/auth/open-api/generate-schema',
          title: 'Auth e organizações',
        },
      ],
    }),
  );
  return document;
}
