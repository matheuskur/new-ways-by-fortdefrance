# 03 — Contrato único da API entre backend e frontend

**Prioridade:** média-alta · **Esforço:** médio (1 a 2 dias) · **Depende de:** 02 (verificação no CI)

## Problema

O backend publica o OpenAPI gerado pelos schemas Zod, e o frontend reescreve à mão, em Zod, os schemas das respostas que consome (`features/*/schemas.ts`, `configuracoes/taxas/_services`). Quando um contrato muda no backend, nada avisa que o frontend ficou desatualizado: o erro só aparece em tempo de execução, quando o `parse` falha.

## Abordagem recomendada

Manter os schemas Zod do frontend (a regra de validar respostas continua valendo) e verificar **em tempo de compilação** se eles correspondem ao contrato publicado:

1. O backend exporta o OpenAPI para um arquivo versionado, `backend-nestjs/openapi.json`, que funciona como contrato e foto do estado atual da API.
2. O frontend gera tipos TypeScript a partir desse arquivo com `openapi-typescript`.
3. Cada schema de resposta do frontend declara `satisfies z.ZodType<Tipo gerado>`. Se o backend mudar o contrato, o `pnpm typecheck` do frontend falha.

Alternativa descartada por ora: gerar os próprios schemas Zod (orval ou openapi-zod-client). Elimina a duplicação, mas troca os schemas do domínio por código gerado menos legível e acopla o frontend ao gerador.

## Tarefas

### Backend

- [ ] Conferir se todos os controllers declaram os schemas de resposta no OpenAPI. Sem isso, os tipos gerados ficam `unknown`. Completar onde faltar (`organizations`, `images`, `user-images`).
- [ ] Criar `src/openapi.ts` e o script `openapi:export`, que monta o documento com `SwaggerModule.createDocument` sem abrir porta e grava `openapi.json` com chaves ordenadas (diff estável). Verificar se a criação da aplicação conecta ao banco ou ao S3; se conectar, isolar os módulos necessários ou fornecer ambiente fictício.
- [ ] Versionar `openapi.json` e registrar no `backend-nestjs/AGENTS.md` a exceção à regra de não versionar artefatos gerados, com a obrigação de rodar `pnpm openapi:export` ao mudar rotas ou DTOs.

### Frontend

- [ ] Adicionar `openapi-typescript` (dev) e o script `api:types`, que gera `lib/api-types.ts` a partir de `../backend-nestjs/openapi.json`. Decidir se o arquivo gerado é versionado (recomendado não: gerar antes de `typecheck` e `build`, com o arquivo no `.gitignore`).
- [ ] Aplicar `satisfies z.ZodType<...>` aos schemas de resposta das rotas Nest: card-fees, organizations, user-images.
- [ ] As rotas nativas do Better Auth (`/api/auth/*`) ficam fora desta etapa; avaliar depois o uso de `/api/auth/open-api/generate-schema`.
- [ ] Registrar o fluxo no `frontend-nextjs/AGENTS.md`.

### CI

- [ ] No job do backend: rodar `pnpm openapi:export` e falhar se houver diff em `openapi.json`.
- [ ] No job do frontend: rodar `pnpm api:types` antes do typecheck.
- [ ] Rodar o job do frontend também quando `backend-nestjs/openapi.json` mudar.

## Critério de conclusão

- Renomear de propósito um campo de resposta no backend e exportar o contrato faz o `pnpm typecheck` do frontend falhar.
