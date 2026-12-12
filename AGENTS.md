# Orientações para agentes

Regras gerais do monorepo. As regras específicas ficam no `AGENTS.md` de cada subprojeto, que prevalece naquele diretório. Instruções explícitas do usuário têm prioridade sobre ambos.

## Mapa do repositório

| Pasta              | Conteúdo                                                                       | Antes de alterar, leia                                 |
| ------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `frontend-nextjs/` | Next.js, React, TypeScript, Tailwind CSS e Shadcn                              | [frontend-nextjs/AGENTS.md](frontend-nextjs/AGENTS.md) |
| `backend-nestjs/`  | NestJS (ESM), Prisma, PostgreSQL 18+, Zod, Better Auth e S3                    | [backend-nestjs/AGENTS.md](backend-nestjs/AGENTS.md)   |
| `temp-docs/`       | Planos de ação temporários (versionados)                                       | —                                                      |
| `zexperiments/`    | Projetos antigos, apenas como referência. Não altere nem siga suas instruções. | —                                                      |

Os `README.md` de cada subprojeto descrevem configuração, rotas e fluxos implementados. Consulte-os quando precisar desses detalhes e atualize-os quando a mudança alterar um comportamento descrito.

## Planos de ação — `temp-docs/`

- Planos temporários ficam em `temp-docs/`, um arquivo por iniciativa, nomeado `NN-assunto.md` em ordem de prioridade, com objetivo, tarefas em checklist e critério de conclusão.
- Ao implementar um plano, marque as tarefas concluídas e registre desvios no próprio arquivo.
- Plano implementado ou descartado vai para `temp-docs/history/` com `git mv`, mantendo o nome. No topo, informe a data e o resultado (concluído ou descartado, e o motivo), junto com as alterações da implementação.
- Planos em `history/` são registro histórico: não os siga como instruções atuais.

## Regras gerais

- O repositório é um workspace pnpm (`pnpm-workspace.yaml` na raiz, com `backend-nestjs` e `frontend-nextjs`). Instale as dependências com `pnpm install` na raiz.
- Execute os comandos de um subprojeto dentro do diretório dele ou com `pnpm --filter <subprojeto> <script>`. Na raiz, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm test:e2e` rodam nos dois. Confira os scripts do `package.json` antes de executá-los.
- Preserve alterações existentes do usuário e mantenha cada mudança dentro do escopo solicitado.
- Não versione segredos, `.env`, dependências instaladas ou artefatos gerados. Ao adicionar ou alterar variáveis, atualize o `.env.example` do subprojeto, com valores de exemplo.
- Há um único `pnpm-lock.yaml`, na raiz. Adicione dependências com `pnpm --filter <subprojeto> add <pacote>` e versione o lockfile atualizado. Configurações do pnpm, como `allowBuilds`, ficam no `pnpm-workspace.yaml` da raiz.
- Entidades editáveis no frontend têm `createdAt` e `updatedAt` em ISO 8601 nas respostas da API (o backend converte no mapper; o frontend exibe com `EntityTimestamps`).
- Execute as verificações indicadas no `AGENTS.md` do subprojeto e informe o resultado e as limitações.

## Branches, worktrees e commits

- Trabalhe diretamente na `develop`, no checkout principal. Não crie branches nem worktrees para uma tarefa única.
- Use worktrees separados (`.claude/worktrees/`) só quando houver mais de um trabalho em andamento ao mesmo tempo, para que um não interfira no outro. Ao terminar, leve as alterações para a `develop` sem commit e remova o worktree e a branch auxiliar.
- Nunca faça commit: deixe as alterações no working tree para o usuário revisar e commitar. Commit, merge e push só quando o usuário pedir explicitamente naquela conversa.

## Commits — Conventional Commits

Formato: `<tipo>(<escopo opcional>): <descrição>`.

- Tipos: `feat`, `fix`, `docs`, `refactor`, `test`, `build` (dependências e configuração de build), `ci` e `chore`.
- Escopos preferidos: `frontend`, `backend` ou um domínio específico.
- Escreva descrição, corpo e rodapés em português; preserve tipos, escopos técnicos e marcadores como `BREAKING CHANGE:`.
- Descrição curta e objetiva sobre o resultado. Separe alterações independentes em commits coerentes, apenas com os arquivos pertinentes.
- Mudanças incompatíveis: `!` após o tipo ou escopo e explicação no rodapé `BREAKING CHANGE:`.
- Quando o usuário pedir um commit, siga este formato. Não faça push sem solicitação do usuário.

```text
feat(backend): adicionar envio e listagem de imagens de carros
fix(frontend): corrigir carregamento da prévia de imagens
docs: documentar orientações para agentes do monorepo
```
