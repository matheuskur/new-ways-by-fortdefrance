# 06 — Arquivar `zexperiments/`

**Prioridade:** baixa · **Esforço:** pequeno · **Depende de:** confirmação do usuário (remove código do `develop`)

## Problema

`zexperiments/` (hoje só o projeto antigo `frontend-next-old`; o `backend-fastify` foi removido em 12/12/2026 e fica no histórico do Git, antes do commit que o remove) é código morto na branch principal: aparece nas buscas, tem `AGENTS.md` próprio com regras diferentes e confunde agentes e pessoas sobre o que está em uso.

## Tarefas

- [ ] Conferir que nada no código ativo depende da pasta. Hoje só há um comentário de origem em `backend-nestjs/src/shared/database/seeds/card-fees.data.ts`; os dados já foram copiados.
- [ ] Criar a tag `archive/zexperiments` no commit atual, para preservar o código no histórico, e enviá-la ao GitHub (push só com autorização do usuário).
- [ ] Remover `zexperiments/` em um commit `chore`, citando a tag na mensagem.
- [ ] Atualizar o comentário do seed para apontar a tag e remover a linha `zexperiments/` do mapa no `AGENTS.md` da raiz.
- [ ] Remover referências restantes em `.vscode/`, se houver.

## Critério de conclusão

- `grep -rn zexperiments` nos subprojetos e no `AGENTS.md` só encontra referências à tag; `git show archive/zexperiments:zexperiments` mostra o código arquivado.
