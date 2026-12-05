# 04 — Testes de integração e cobertura HTTP

**Prioridade:** média · **Esforço:** médio-grande (2 a 4 dias) · **Depende de:** 02

## Problema

- Os testes do backend simulam banco e S3. Não verificam se as migrações aplicam num PostgreSQL 18 real (`uuidv7()`, colunas calculadas, CHECK constraints, chaves estrangeiras compostas) nem se as URLs assinadas funcionam num S3 de verdade (PUT condicional, `HeadObject`).
- `test/e2e/` cobre só `app` e `card-fees`. Fotos de usuário, empresas e convites, a parte mais sensível, têm apenas testes unitários.
- O frontend não testa fluxos no navegador.

## Tarefas

### Etapa A — e2e HTTP do backend, com simulações (sem Docker)

- [ ] `test/e2e/user-images.e2e-spec.ts`: 401 sem sessão; 404 para foto de outro usuário; `complete` rejeitando tipo ou tamanho inválidos; `attach` fora do prazo de 1 hora.
- [ ] `test/e2e/organizations.e2e-spec.ts`: listagem só com as empresas do usuário; membro removido perde o acesso na requisição seguinte.
- [ ] `test/e2e/card-fees.e2e-spec.ts`: completar o isolamento entre empresas (IDs de outra empresa retornam 404) e as permissões (membro comum recebe 403 nas escritas).
- [ ] Convites: 502 `INVITATION_EMAIL_FAILED` com SMTP simulado falhando; `resend: true` recusado.

### Etapa B — integração real do backend (exige Docker)

- [ ] Adicionar `testcontainers` e `@testcontainers/postgresql` (dev). Criar `vitest.config.integration.ts`, a pasta `test/integration/` e o script `test:integration`.
- [ ] Container `postgres:18-alpine`: aplicar todas as migrações de `drizzle/` do zero e rodar `pnpm db:seed` duas vezes (verifica se pode ser reexecutado).
- [ ] Container de S3 compatível (MinIO ou similar): fluxo completo de foto de usuário com PUT real na URL assinada, conferindo o 412 do PUT condicional repetido. Antes, verificar se o serviço escolhido suporta `If-None-Match` em PUT; se não suportar, cobrir o modo `S3_USE_CONDITIONAL_UPLOAD=false`.
- [ ] Repositories de taxas e de empresas contra o banco real: filtros por `organizationId` e violação das chaves estrangeiras compostas.
- [ ] Atualizar `backend-nestjs/AGENTS.md`: os testes de integração ficam em `test/integration/` e declaram a dependência de Docker.
- [ ] CI: job `backend-integration` (o runner Ubuntu já tem Docker), em PRs e no `develop`.

### Etapa C — fluxos no navegador do frontend (opcional, depois de A e B)

- [ ] Avaliar Playwright com backend e banco em containers para 3 fluxos principais: login → seleção de empresa → calculadora; edição de taxas por owner; envio de foto de perfil.
- [ ] Se aprovado, criar plano próprio, pelo custo de manutenção.

## Critério de conclusão

- Etapas A e B no CI e passando. Uma migração quebrada ou um filtro de `organizationId` removido de um repository faz algum teste falhar.
