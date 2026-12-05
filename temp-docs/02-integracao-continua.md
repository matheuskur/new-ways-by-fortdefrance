# 02 — Integração contínua (GitHub Actions)

**Prioridade:** alta · **Esforço:** pequeno (meio dia) · **Depende de:** 01 (para o lint passar sem avisos)

## Problema

Não há pipeline. A qualidade depende de alguém lembrar de rodar lint, typecheck, testes e build nos dois subprojetos antes de cada commit.

## Tarefas

- [ ] Adicionar `"packageManager": "pnpm@12.14.0"` ao `frontend-nextjs/package.json`, igual ao backend, para fixar a versão do pnpm no CI.
- [ ] Criar `.github/workflows/ci.yml`:
  - Gatilhos: `pull_request` e `push` em `develop`.
  - Filtro por caminho (`paths`) para rodar só o job do subprojeto alterado; a mudança no próprio workflow roda os dois.
  - `concurrency` por branch, cancelando execuções anteriores.
  - Node.js 24, `pnpm/action-setup` e `actions/setup-node` com `cache: pnpm` e `cache-dependency-path` apontando para o lockfile do subprojeto.
  - `pnpm install --frozen-lockfile`.
- [ ] Job **backend** (`working-directory: backend-nestjs`): `pnpm lint`, `pnpm test`, `pnpm test:e2e` e `pnpm build`. Os testes atuais simulam banco e S3; não precisam de serviços.
- [ ] Job **frontend** (`working-directory: frontend-nextjs`): `pnpm lint --max-warnings 0`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm test:e2e`. O build usa o `API_URL` padrão.
- [ ] Conferir se algum passo exige variáveis de ambiente (por exemplo, a validação do ambiente no build ou nos testes do backend) e defini-las no workflow com valores fictícios, sem segredos reais.
- [ ] Documentar o CI no `AGENTS.md` da raiz: quais verificações são obrigatórias e que o workflow deve acompanhar os scripts dos `package.json`.
- [ ] **Ação do usuário no GitHub:** proteger a branch `develop`, exigindo os jobs do CI aprovados para o merge.

## Evoluções previstas em outros planos

- Plano 03: verificar se o `openapi.json` versionado está atualizado.
- Plano 04: job de integração com Docker (PostgreSQL e S3 compatível).

## Critério de conclusão

- Um PR de teste executa os dois jobs com sucesso; um erro de lint proposital faz o job falhar.
