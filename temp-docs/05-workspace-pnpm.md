# 05 — Workspace pnpm na raiz (avaliar)

**Prioridade:** baixa · **Esforço:** pequeno a médio · **Depende de:** 02 e 03 (decidir depois deles)

## Problema

Cada subprojeto tem seu `pnpm-workspace.yaml` (só `allowBuilds`), seu lockfile e suas versões de dependências. Zod é a mesma versão nos dois, mas TypeScript já diverge (5.9 no frontend, 6.0 no backend). Não há comandos na raiz para rodar as verificações dos dois projetos.

## Decisão a tomar

Unificar em um workspace só vale a pena se houver código compartilhado (por exemplo, um pacote `contracts` com o OpenAPI e os tipos gerados) ou se o CI ficar visivelmente mais simples. Se o plano 03 funcionar bem lendo `../backend-nestjs/openapi.json`, este plano pode ser **descartado**. Nesse caso, mover o arquivo para `history/` com a nota "descartado" e o motivo.

## Tarefas (se aprovado)

- [ ] Criar na raiz `pnpm-workspace.yaml` (`packages: [frontend-nextjs, backend-nestjs]`, juntando os `allowBuilds`) e um `package.json` com `packageManager` e os scripts `lint`, `test` e `build`, via `pnpm -r`.
- [ ] Remover os `pnpm-workspace.yaml` e `pnpm-lock.yaml` dos subprojetos e gerar o lockfile único na raiz. Conferir que `next build` e `nest build` continuam resolvendo as dependências (cuidado com o hoisting e com o caminho `node_modules/next/dist/docs/` citado no `AGENTS.md`).
- [ ] Ajustar o CI (um único install com cache) e as regras do `AGENTS.md` da raiz (hoje: "atualize o `pnpm-lock.yaml` do subprojeto").
- [ ] Opcional: alinhar a versão do TypeScript entre os projetos.

## Critério de conclusão

- `pnpm install` na raiz, depois `pnpm -r lint`, `pnpm -r test` e `pnpm -r build` passando; o CI usa um install só.
