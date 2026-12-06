import type { OpenAPIObject } from '@nestjs/swagger';

const methods = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const;
// Um schema sem nenhuma destas chaves vira `unknown` nos tipos gerados pelo frontend.
const describingKeys = ['type', 'properties', 'items', 'anyOf', 'oneOf', 'allOf', 'enum', 'const', '$ref'];

function describesShape(schema: unknown): boolean {
  return (
    typeof schema === 'object' &&
    schema !== null &&
    describingKeys.some((key) => key in schema)
  );
}

/**
 * Lista as operações que não cumprem a regra do contrato: uma resposta 2xx com schema JSON
 * descritivo ou somente 204. Rotas fora do contrato usam @ApiExcludeEndpoint/@ApiExcludeController.
 */
export function findUndeclaredResponses(document: OpenAPIObject): string[] {
  const violations: string[] = [];
  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of methods) {
      const operation = item[method];
      if (!operation) continue;
      const success = Object.entries(operation.responses ?? {}).filter(([status]) =>
        /^2\d\d$/.test(status),
      );
      const valid =
        success.length > 0 &&
        success.every(([status, response]) => {
          if (status === '204') return true;
          const schema = (response as { content?: Record<string, { schema?: unknown }> })
            .content?.['application/json']?.schema;
          return describesShape(schema);
        });
      if (!valid) {
        violations.push(
          `${method.toUpperCase()} ${path}: declare @ApiOkResponse/@ApiCreatedResponse com standardSchema, ` +
            '@ApiNoContentResponse com @HttpCode(204) ou exclua a rota com @ApiExcludeEndpoint.',
        );
      }
    }
  }
  return violations;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
  );
}

// Chaves ordenadas e newline final para um diff estável.
export function serializeOpenApi(document: OpenAPIObject): string {
  return `${JSON.stringify(sortKeys(document), null, 2)}\n`;
}
