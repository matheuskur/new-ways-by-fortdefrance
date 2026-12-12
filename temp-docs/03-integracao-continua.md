# 03 — Integração contínua (GitHub Actions)

**Prioridade:** alta · **Esforço:** pequeno (meio dia) · **Depende de:** 01, 05 e 02 (concluídos)

## Problema

Não há pipeline. A qualidade depende de alguém lembrar de rodar lint, typecheck, testes e build nos dois subprojetos antes de cada commit.

## Tarefas

- [ ] Criar `.github/workflows/ci.yml`:
  - Gatilhos: `pull_request` e `push` em `develop`.
  - Filtro por caminho (`paths`) para rodar só o job do subprojeto alterado; a mudança no próprio workflow roda os dois.
  - `concurrency` por branch, cancelando execuções anteriores.
  - Node.js 24, `pnpm/action-setup` (versão lida do `packageManager` do `package.json` da raiz) e `actions/setup-node` com `cache: pnpm`, usando o `pnpm-lock.yaml` da raiz.
  - `pnpm install --frozen-lockfile` na raiz (instala o workspace inteiro).
- [ ] Job **backend** (`working-directory: backend-nestjs`): `pnpm lint`, `pnpm test`, `pnpm test:e2e` e `pnpm build`. Os testes atuais simulam banco e S3; não precisam de serviços.
- [ ] Job **frontend** (`working-directory: frontend-nextjs`): `pnpm lint --max-warnings 0`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm test:e2e`. O build usa o `API_URL` padrão.
- [ ] Conferir se algum passo exige variáveis de ambiente (por exemplo, a validação do ambiente no build ou nos testes do backend) e defini-las no workflow com valores fictícios, sem segredos reais.
- [ ] Documentar o CI no `AGENTS.md` da raiz: quais verificações são obrigatórias e que o workflow deve acompanhar os scripts dos `package.json`.
- [ ] **Ação do usuário no GitHub:** proteger a branch `develop`, exigindo os jobs do CI aprovados para o merge.

## Evoluções previstas em outros planos

- Plano 12 (Prisma): o `postinstall` gera o Prisma Client. Acrescentar o job `backend-integration` (`pnpm test:integration`, exige Docker), em matriz com `TEST_POSTGRES_IMAGE` `postgres:15-alpine` (mínima) e `postgres:18-alpine`, e a verificação de schema sem migração: `prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema --exit-code`.
- Plano 02: o `pnpm test:e2e` do backend já verifica o `openapi.json` e o `typecheck`/`build` do frontend já geram os tipos; incluir `backend-nestjs/openapi.json` no filtro de caminhos do job do frontend.
- Plano 04: job de integração com Docker (PostgreSQL e S3 compatível).

## Critério de conclusão

- Um PR de teste executa os dois jobs com sucesso; um erro de lint proposital faz o job falhar.
