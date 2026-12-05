# 05 — Workspace pnpm na raiz

> **Concluído em 2026-12-05**, antes dos planos 02 a 04, a pedido do usuário. Detalhes em "Registro da implementação", no fim do arquivo.

**Prioridade:** baixa · **Esforço:** pequeno a médio · **Depende de:** 02 e 03 (decidir depois deles)

## Problema

Cada subprojeto tem seu `pnpm-workspace.yaml` (só `allowBuilds`), seu lockfile e suas versões de dependências. Zod é a mesma versão nos dois, mas TypeScript já diverge (5.9 no frontend, 6.0 no backend). Não há comandos na raiz para rodar as verificações dos dois projetos.

## Decisão a tomar

Unificar em um workspace só vale a pena se houver código compartilhado (por exemplo, um pacote `contracts` com o OpenAPI e os tipos gerados) ou se o CI ficar visivelmente mais simples. Se o plano 03 funcionar bem lendo `../backend-nestjs/openapi.json`, este plano pode ser **descartado**. Nesse caso, mover o arquivo para `history/` com a nota "descartado" e o motivo.

## Tarefas (se aprovado)

- [x] Criar na raiz `pnpm-workspace.yaml` (`packages: [frontend-nextjs, backend-nestjs]`, juntando os `allowBuilds`) e um `package.json` com `packageManager` e os scripts `lint`, `test` e `build`, via `pnpm -r`.
- [x] Remover os `pnpm-workspace.yaml` e `pnpm-lock.yaml` dos subprojetos e gerar o lockfile único na raiz. Conferir que `next build` e `nest build` continuam resolvendo as dependências (cuidado com o hoisting e com o caminho `node_modules/next/dist/docs/` citado no `AGENTS.md`).
- [x] Ajustar o CI (um único install com cache) e as regras do `AGENTS.md` da raiz (hoje: "atualize o `pnpm-lock.yaml` do subprojeto").
- [ ] Opcional: alinhar a versão do TypeScript entre os projetos (não feito; ver registro).

## Critério de conclusão

- `pnpm install` na raiz, depois `pnpm -r lint`, `pnpm -r test` e `pnpm -r build` passando; o CI usa um install só.

## Registro da implementação

- **Arquivos na raiz:**
  - `pnpm-workspace.yaml`: os dois subprojetos e a união dos `allowBuilds`;
  - `package.json`: `packageManager: pnpm@12.14.0`, `engines.node >=22.18` (exigido pelos testes do frontend) e scripts com `pnpm -r`;
  - `.gitignore`: o `node_modules/` da raiz (virtual store).
- **Removidos dos subprojetos:** os `pnpm-workspace.yaml` e `pnpm-lock.yaml`, e o `packageManager` do backend, que agora vem da raiz.
- **Lockfile:** os dois lockfiles foram unidos por script, sem nova resolução, para preservar as versões. Houve 14 conflitos de dependências transitivas (Babel, browserslist, ajv, strip-ansi), todos com diferença de patch, resolvidos com a versão do frontend. Depois, `pnpm install --fix-lockfile` normalizou o arquivo. Nenhuma dependência direta mudou de versão.
- **Efeito colateral:** no backend, `better-auth` e `@better-auth/cli` passaram a resolver os peers opcionais `next`, `react` e `react-dom` disponíveis no workspace. O backend não importa as integrações com Next.js, então não há efeito em tempo de execução.
- **TypeScript:** continua 5.9 no frontend e 6.0 no backend. Alinhar exige testar o Next.js com TS 6; fica para um plano futuro, se necessário.
- **Next.js:** o caminho `frontend-nextjs/node_modules/next/dist/docs/` continua válido, e o build não emitiu avisos de raiz do workspace.

Verificações na raiz: `pnpm lint`, `pnpm typecheck`, `pnpm test` (backend 178, frontend 63), `pnpm build` e `pnpm test:e2e` (backend 28, frontend 9), todos passando.
