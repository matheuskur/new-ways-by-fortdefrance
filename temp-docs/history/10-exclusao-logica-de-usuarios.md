# 10 — Exclusão lógica (soft-delete) de usuários e superusuários

> **Concluído em 2026-12-08.** Exclusão e restauração de contas pela área do superusuário, com bloqueio de sessão no Better Auth. Migração 0015 aplicada no banco local e fluxo conferido no navegador. Desvios registrados no fim do arquivo.

**Prioridade:** média · **Esforço:** médio (1 dia) · **Depende de:** planos 08 e 09, já concluídos

## Objetivo

Permitir que um superusuário exclua uma conta sem apagar dados. A conta fica marcada como excluída, perde o acesso na hora e pode ser restaurada. Vínculos, autoria (`created_by`/`updated_by`) e auditoria continuam válidos.

## Situação atual

- Nenhuma rota remove contas.
- Tabelas ligadas a `user`:
  - `session`, `account`, `member` e `invitation` usam `on delete cascade`;
  - `user_images` usa `restrict`.
  Uma exclusão física apagaria vínculos e convites sem deixar como restaurar. A exclusão lógica evita isso.

## Decisões

- **Marca:** colunas `user.deleted_at` (`timestamptz`, nula) e `user.deleted_by` (texto com o id do superusuário, sem chave estrangeira, como no plano 09). A conta está ativa quando `deleted_at` é nulo.
- **Sem o plugin `admin` do Better Auth.** O `banUser` dele faria parte do trabalho, mas o plugin traz o próprio campo `role` (conflita com `user.role`) e várias rotas novas. Uma coluna e um hook resolvem com menos superfície.
- **Quem exclui:** só o superusuário, pela aba Usuários da área de administração. A exclusão da própria conta pelo usuário fica fora deste plano.
- **E-mail mantido:** a conta excluída continua com o e-mail, que segue único. Quem quiser voltar é restaurado, não se cadastra de novo. Anonimização (LGPD) fica fora do escopo.
- **Vínculos mantidos:** `member` não é apagado, para a restauração devolver as empresas. Mas a exclusão é **recusada** se a pessoa for a única proprietária de alguma empresa (`LAST_OWNER`), para nenhuma empresa ficar sem proprietário ativo.
- **Superusuário:** excluir um superusuário revoga o papel na mesma transação, com o lock consultivo, as regras e os avisos que já existem:
  - não exclui a si mesmo;
  - não exclui o último superusuário ativo;
  - todos os superusuários recebem o e-mail de revogação.
  A restauração devolve a conta como usuário comum. O papel só volta por uma nova concessão, para nenhum acesso administrativo retornar em silêncio.
- **Regra de acesso:** `isSuperuser` passa a exigir também a conta ativa, e as consultas de superusuários ativos ignoram contas excluídas.

## Como a conta perde o acesso

1. **Sessões:** são apagadas **depois** do commit que marca a exclusão. Assim, uma sessão criada durante a transação também é removida.
2. **Novas sessões:** `databaseHooks.session.create.before` do Better Auth recusa contas excluídas com `403` e `code: 'ACCOUNT_DELETED'`. Isso cobre o login, o login automático após confirmar o e-mail e a redefinição de senha seguida de login. O hook só roda depois da senha correta, então não revela a existência da conta a quem não tem a senha.
3. **E-mails:** redefinição de senha e reenvio de confirmação não são enviados para contas excluídas. A resposta continua a mesma, sem revelar nada.
4. **Defesa extra:** o `AuthGuard` já valida a sessão no banco a cada requisição (sem cookie cache). Como a sessão foi apagada, não é preciso consultar `deleted_at` em toda requisição.

## Riscos avaliados

| Risco | Tratamento |
| --- | --- |
| Sessão criada entre a marcação e a limpeza | Sessões apagadas depois do commit e hook de criação de sessão. |
| Empresa sem proprietário ativo | Exclusão recusada para quem é o único proprietário de alguma empresa. |
| Sistema sem superusuário ou superusuário excluindo a si mesmo | Mesmas regras e lock da revogação (`LAST_SUPERUSER`, `SUPERUSER_SELF_REVOKE`). |
| Acesso administrativo voltando na restauração | O papel é revogado na exclusão e não volta automaticamente. |
| Conta excluída adicionada ou convidada de novo | Criar empresa e adicionar membro recusam com `USER_DELETED`. O convite nativo é recusado no hook `beforeCreateInvitation`. |
| Mesma pessoa querendo se cadastrar de novo | O cadastro com o e-mail falha como hoje (e-mail já usado). O caminho é a restauração. Fica documentado. |
| Excluídos aparecendo nas listas das empresas | As rotas nativas de membros do Better Auth continuam listando os vínculos. Na área do superusuário, a conta aparece com o selo "Excluída". Filtrar as listas do proprietário fica para quando incomodar. |
| Registros que apontam para a conta | Sem perda: autoria, auditoria e convites guardam o id, que continua existindo. |
| Exclusão física acidental | Nenhuma rota apaga `user`. O `restrict` de `user_images` continua barrando exclusões diretas no banco. |

## Tarefas

### Backend

- [x] Migração: `user.deleted_at` e `user.deleted_by`. Declarar os dois em `user.additionalFields` com `input: false` e `returned: false`, para o Better Auth carregá-los sem expor nem aceitar pelo corpo.
- [x] `databaseHooks.session.create.before`: recusar conta excluída com `ACCOUNT_DELETED`.
- [x] Não enviar redefinição de senha nem confirmação para contas excluídas.
- [x] `beforeCreateInvitation`: recusar convite para o e-mail de uma conta excluída.
- [x] `isSuperuser` exige a conta ativa; `listActiveSuperusers` e a regra do último superusuário ignoram excluídos.
- [x] Repositório do superusuário:
  - `softDeleteUser(id, actorId)`: transação com o lock consultivo. Confere se a conta existe e está ativa, se não é o único proprietário de alguma empresa e, se for superusuário, as regras de revogação. Depois marca `deleted_at`/`deleted_by`, rebaixa o papel se preciso e grava a auditoria (`user.delete`, mais `superuser.revoke` quando houver).
  - `restoreUser(id, actorId)`: limpa a marca e grava a auditoria (`user.restore`).
  - Depois do commit da exclusão: apagar as sessões da conta.
- [x] Rotas: `DELETE /superuser/users/:id` e `POST /superuser/users/:id/restore` (204). Erros com `code`: `USER_NOT_FOUND`, `USER_ALREADY_DELETED`, `USER_NOT_DELETED`, `SELF_DELETE`, `LAST_OWNER`, `LAST_SUPERUSER`.
- [x] `GET /superuser/users` devolve `deletedAt` e aceita o filtro `status=active|deleted|all` (padrão `all`).
- [x] Criar empresa e adicionar membro recusam contas excluídas (`USER_DELETED`).
- [x] E-mails:
  - à pessoa, avisando que a conta foi desativada ou restaurada;
  - aos superusuários, o aviso de revogação que já existe, quando a conta era de superusuário.
- [x] Exportar o `openapi.json`.

### Frontend (área do superusuário)

- [x] Aba Usuários: selo "Excluída" com a data, filtro de situação e ações "Excluir conta" (`ConfirmDialog` destrutivo, com aviso extra quando for superusuário) e "Restaurar conta" (`ConfirmDialog` informativo). A ação fica bloqueada (`blockedReason`) para a própria conta.
- [x] Mensagens para os novos códigos de erro.
- [x] Login: mensagem própria para `ACCOUNT_DELETED` ("Esta conta foi desativada. Fale com o administrador do sistema.").

### Testes e documentação

- [x] Unitários do repositório (lock, ordem das operações, regras e auditoria) e do serviço (sessões apagadas após o commit, e-mails).
- [x] E2E com Better Auth real:
  - conta excluída não entra, nem pela confirmação de e-mail;
  - perde a sessão ativa;
  - não recebe redefinição de senha;
  - restaurada, volta a entrar sem o papel de superusuário.
- [x] E2E da área: 401/403 nas rotas novas, bloqueios (`SELF_DELETE`, `LAST_OWNER`, `LAST_SUPERUSER`) e filtro de situação.
- [x] READMEs e AGENTS do backend e do frontend.

### Validação

- [x] Lint, build e testes dos dois subprojetos.
- [x] Migração no banco local, depois de confirmar o destino.
  - Aplicada em 2026-12-08 em `localhost:5432/fortdefrance_db`: 2 contas, nenhuma marcada como excluída.
- [x] Conferir no navegador: excluir e restaurar uma conta de teste, login recusado e selo na lista.
  - Conferido em 2026-12-08 com `matheuskur7.1@gmail.com`: bloqueio da própria conta, exclusão (sessões apagadas e auditoria), selo e filtro, restauração como usuário comum. O login recusado ficou coberto pelo e2e, sem a senha da conta.

## Desvios na implementação

- **`isSuperuser` não mudou.** A exclusão revoga o papel na mesma transação, então uma conta excluída nunca tem `role = 'superuser'`. Além disso, a sessão do Better Auth não traz `deletedAt` (`returned: false`). As consultas de superusuários ativos, a contagem do último superusuário e os destinatários dos avisos filtram `deleted_at is null`, para o caso de uma alteração feita direto no banco.
- **Convite:** a recusa fica no hook `before` global, na rota `/organization/invite-member`, e não em `beforeCreateInvitation`. O hook global tem o adaptador para buscar a conta pelo e-mail.
- **Último proprietário:** alterar cargo e remover membro pela área do superusuário também passaram a ignorar proprietários de contas excluídas. Assim, nenhuma operação deixa a empresa sem proprietário ativo.
- **Código `LAST_OWNER`:** reaproveitado na exclusão, com os nomes das empresas na mensagem. A tela mostra essa mensagem.
- **Último superusuário pela tela:** não acontece, porque quem exclui também é um superusuário ativo. A regra fica no repositório, coberta pelo teste unitário, contra exclusões simultâneas.
- **Ajustes da conferência:** a busca e o filtro de situação ficam na mesma linha. O `ConfirmDialog` usa o botão padrão no tom `info`, para restaurar não parecer uma ação destrutiva.
- **Frontend:** novo helper `getErrorMessage` em `lib/api.ts`. O selo "Excluída" usa a variante neutra do `Badge`, que não tem variante destrutiva.

## Fora do escopo

- Exclusão da própria conta pelo usuário.
- Exclusão física, anonimização e prazo de retenção (LGPD).
- Esconder contas excluídas nas telas do proprietário da empresa.

## Critério de conclusão

O superusuário exclui e restaura contas pela área de administração. Uma conta excluída perde as sessões e não consegue criar outra, nem por login, confirmação de e-mail ou redefinição de senha. Nenhuma empresa fica sem proprietário ativo, o sistema mantém ao menos um superusuário ativo e a restauração não devolve o papel administrativo. Os testes cobrem cada caminho de acesso.
