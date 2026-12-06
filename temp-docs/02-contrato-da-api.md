# 02 — Contrato único da API entre backend e frontend

**Prioridade:** alta · **Esforço:** médio (1 a 2 dias) · **Depende de:** nada. Vem antes da integração contínua (03), que depois só executa as verificações criadas aqui.

## Problema

O backend publica o OpenAPI gerado pelos schemas Zod, e o frontend reescreve à mão, em Zod, os schemas das respostas que consome (`features/*/schemas.ts`, `configuracoes/taxas/_services`). Quando um contrato muda no backend, nada avisa que o frontend ficou desatualizado: o erro só aparece em tempo de execução, quando o `parse` falha.

## Abordagem

Manter os schemas Zod do frontend (a regra de validar respostas continua valendo) e verificar **em tempo de compilação** se eles correspondem ao contrato publicado:

1. Toda rota Nest declara o schema da sua resposta no OpenAPI. Isso passa a ser uma regra verificada por teste, não uma convenção.
2. O backend exporta o OpenAPI para um arquivo versionado, `backend-nestjs/openapi.json`, que serve de contrato e de retrato do estado atual da API. Um teste falha se o arquivo estiver desatualizado.
3. O frontend gera tipos TypeScript a partir desse arquivo com `openapi-typescript`.
4. Cada schema de resposta do frontend declara `satisfies z.ZodType<Tipo gerado>`. Se o backend mudar o contrato, o `pnpm typecheck` do frontend falha.

Como esta etapa vem antes do CI, as garantias ficam nos scripts que já são obrigatórios localmente (`pnpm test`, `pnpm typecheck`, `pnpm build`). O plano 03 só os executa no pipeline.

Alternativa descartada por ora: gerar os próprios schemas Zod (orval ou openapi-zod-client). Isso elimina a duplicação, mas troca os schemas do domínio por código gerado menos legível e acopla o frontend ao gerador.

## Situação atual (conferida em 2026-12-06)

- Todos os controllers de domínio (`card-fees`, `organization`, `images`, `user-images`) já declaram as respostas de sucesso com `@ApiOkResponse` ou `@ApiCreatedResponse` e `standardSchema`. As rotas sem corpo usam `@HttpCode(204)` e `@ApiNoContentResponse`.
- Exceção: `GET /` (`app.controller.ts`) retorna `'Hello World!'` sem declarar a resposta.
- Os schemas saem **inline** no documento, sem `$ref` em `components.schemas` (o e2e lê `paths['/organizations'].get.responses['200'].content['application/json'].schema.items`). Por isso, os tipos do frontend serão extraídos de `paths`, não de `components`.
- O documento é montado em `src/shared/config/documentation.ts`, e o e2e (`test/e2e/app.e2e-spec.ts`) já cria a aplicação com banco, auth e S3 simulados para servi-lo.

## Regra: toda rota declara o schema da resposta

Cada operação do OpenAPI gerado pelo Nest deve cumprir uma das condições:

- ter uma resposta 2xx com `content['application/json'].schema` não vazio. Schemas como `{}` ou sem `type`, `properties`, `items`, `anyOf`/`oneOf` ou `enum` contam como ausentes, porque viram `unknown` no frontend;
- ou declarar só `204` (sem corpo);
- ou estar fora da documentação de propósito, com `@ApiExcludeEndpoint()` ou `@ApiExcludeController()`.

As respostas de erro (4xx) não entram na regra nesta etapa, porque o frontend as trata pelo formato padrão de erro.

## Tarefas

### Backend

- [ ] Extrair de `setupDocumentation` uma função `createOpenApiDocument(app)` que só monta o documento, para reutilizá-la no export e nos testes.
- [ ] Teste `test/e2e/openapi-contract.e2e-spec.ts`, reutilizando a montagem simulada do `app.e2e-spec.ts` (extrair para `test/fixtures` se preciso), que:
  - percorre todas as operações e falha listando as rotas que violam a regra acima, com mensagem que indique o decorator a adicionar;
  - compara o documento gerado com `openapi.json` e falha se forem diferentes, orientando a rodar `pnpm openapi:export`.
- [ ] Resolver `GET /`: declarar `@ApiOkResponse({ standardSchema: z.string() })` ou excluí-lo da documentação. Recomendado excluir, porque ele não faz parte do contrato com o frontend.
- [ ] Script `openapi:export`, que grava `openapi.json` com chaves ordenadas e newline final (diff estável). Antes, verificar se `NestFactory.create(AppModule)` conecta ao banco ou ao S3 na inicialização. Se conectar, montar o documento com os mesmos provedores simulados do teste, em vez de exigir serviços reais.
- [ ] Versionar `openapi.json`.
- [ ] Registrar no `backend-nestjs/AGENTS.md`:
  - a regra de declarar o schema de resposta em toda rota;
  - a exceção à regra de não versionar artefatos gerados;
  - a obrigação de rodar `pnpm openapi:export` ao mudar rotas ou DTOs.

### Frontend

- [ ] Adicionar `openapi-typescript` (dev) e o script `api:types`, que gera `lib/api-types.ts` a partir de `../backend-nestjs/openapi.json`. O arquivo gerado fica no `.gitignore`. `typecheck` e `build` rodam `api:types` antes, para não depender de alguém lembrar.
- [ ] Criar em `lib/api-contract.ts` um tipo auxiliar que extrai o corpo da resposta de sucesso a partir de `paths`, por exemplo `ApiResponse<'/card-fees', 'get'>` (200 ou 201, `application/json`).
- [ ] Aplicar `satisfies z.ZodType<ApiResponse<...>>` aos schemas que validam respostas das rotas Nest:
  - card-fees: listagem, catálogo e respostas de criação e edição de provedor e bandeira (`features/card-fees/schemas.ts`, `configuracoes/taxas/_services`);
  - `GET /organizations` (`features/organization/schemas.ts`);
  - images e user-images: URLs de upload e de download, conclusão e respostas `{ status: true }`.
- [ ] Conferir se algum schema do frontend é mais permissivo que o contrato (campo opcional que o backend sempre envia, `nullable` ausente). O `satisfies` acusa a incompatibilidade de tipos, mas não as restrições a mais, como `min(2)` e `uuidv7()`. Essas continuam valendo como validação de execução.
- [ ] As rotas nativas do Better Auth (`/api/auth/*`) ficam fora desta etapa. Avaliar depois o uso de `/api/auth/open-api/generate-schema`.
- [ ] Registrar o fluxo no `frontend-nextjs/AGENTS.md`: schemas de resposta das rotas Nest usam `satisfies` com o tipo do contrato.
- [ ] Atualizar os `README.md` dos dois subprojetos com os novos scripts.

### Integração contínua (fica para o plano 03)

- Job do backend: `pnpm test:e2e` já inclui a verificação do `openapi.json`.
- Job do frontend: `typecheck` e `build` já rodam `api:types`. Só falta disparar o job também quando `backend-nestjs/openapi.json` mudar.

## Critério de conclusão

- Remover o `@ApiOkResponse` de uma rota faz o `pnpm test:e2e` do backend falhar, apontando a rota.
- Alterar um DTO de resposta sem rodar `pnpm openapi:export` faz o `pnpm test:e2e` do backend falhar.
- Renomear de propósito um campo de resposta no backend e exportar o contrato faz o `pnpm typecheck` do frontend falhar.
