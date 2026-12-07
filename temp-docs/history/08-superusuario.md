# 08 — Superusuário

**Prioridade:** alta · **Esforço:** grande (3 a 5 dias) · **Depende de:** nada (o contrato da API, plano 02, já está concluído)

## Objetivo

Criar uma área exclusiva para o superusuário administrar todas as empresas e os usuários do sistema:

- ver e editar os dados de qualquer empresa;
- criar empresas, já com o dono definido;
- atribuir, remover e alterar o papel de membros de qualquer empresa, sem convite;
- consultar os usuários, com um conjunto limitado de dados pessoais;
- conceder e revogar a condição de superusuário de outras contas.

## Decisões

- **Papel guardado no banco:** um campo `role` no usuário (`'user'` ou `'superuser'`, padrão `'user'`). O papel é lido do banco a cada requisição, então conceder ou revogar vale na requisição seguinte.
- **Três formas de definir um superusuário:**
  1. **Seed:** o usuário inicial (`INITIAL_USER_EMAIL` do `.env`) vira superusuário em todo `pnpm db:seed`.
  2. **Área do superusuário:** um superusuário concede ou revoga a condição de outras contas.
  3. **Linha de comando:** `pnpm superuser:grant <email>` e `pnpm superuser:revoke <email>`, para o primeiro acesso em outro ambiente ou para recuperar o acesso.
- **Proteções contra perder o acesso:**
  - pela tela, um superusuário não revoga a si mesmo;
  - nenhuma forma de revogação (tela ou comando) remove o último superusuário.
- **Só contas confirmadas:** conceder superusuário e atribuir a uma empresa exigem usuário existente com `emailVerified = true`. Não há criação de conta pelo superusuário.
- **Usuário inicial sem exceção:** o seed continua criando a conta sem confirmar o e-mail. O papel `superuser` fica gravado desde o seed, mas só vale depois que o usuário confirmar o e-mail pelo link, como qualquer conta.
- **Dados das empresas:** o superusuário vê o cadastro (nome, código, endereço, e-mail, datas) e os membros de qualquer empresa, sem ser membro dela.
- **Dados dos usuários:** expostos apenas `id`, nome, e-mail, e-mail confirmado, foto, data de cadastro, se é superusuário e vínculos (empresa e papel). Nunca saem desta área: sessões, IP, user agent, contas e provedores, hash de senha e tokens. O superusuário não edita dados pessoais, não troca senhas, não exclui contas e não entra na conta de outro usuário.
- **Criação de empresas só pelo superusuário:** a rota nativa `POST /api/auth/organization/create` passa a recusar todos (`allowUserToCreateOrganization: false`). O superusuário cria a empresa já com o dono, sem virar membro dela.
- **Campo próprio, sem o plugin `admin` do Better Auth:** o plugin traria o campo `role`, mas também expõe rotas desnecessárias e arriscadas (entrar na conta de outro usuário, trocar senha, remover e banir usuários). O campo próprio usa o mesmo nome e formato do plugin, então adotá-lo no futuro não exige migrar dados.

## Situação atual (conferida em 2026-12-06, Better Auth 1.7.10)

- `allowUserToCreateOrganization` não está configurado; o padrão do plugin (`true`) deixa qualquer usuário logado criar empresas pela rota nativa. O frontend não tem tela de criação; as empresas atuais vêm do seed, que grava direto no banco.
- `auth.api.createOrganization` chamado no servidor com `userId` e sem sessão é uma ação de sistema: ignora `allowUserToCreateOrganization`, torna o `userId` dono e executa o hook `beforeCreateOrganization`, que já valida endereço e e-mail.
- `auth.api.addMember` existe apenas no servidor e funciona sem sessão, com `organizationId` e `userId`. Ele recusa membro duplicado e respeita o `membershipLimit`, mas **não verifica e-mail confirmado** nem permissões: quem chama é responsável por isso.
- `updateOrganization`, `removeMember` e `updateMemberRole` exigem a sessão de um **membro** da empresa com permissão. O superusuário não é membro, então essas três operações precisam de implementação própria (ver Arquitetura).
- O seed (`InitialSeedService`) cria o usuário inicial **sem** `emailVerified`. Como o login exige e-mail confirmado, hoje o usuário inicial confirma o e-mail pelo link antes do primeiro acesso.
- A sessão é lida do banco a cada requisição (`cookieCache` desligado), e o frontend a valida com `sessionSchema` em `lib/session.ts`.
- A troca de e-mail (`user.changeEmail`) está desligada.

## Arquitetura

### Papel do usuário

- `user.additionalFields.role` no Better Auth (`type: 'string'`, `defaultValue: 'user'`, `input: false`):
  - `input: false` impede que alguém defina o papel pelo cadastro ou pelo `/update-user`;
  - o campo vem tipado na sessão (`session.user.role`), inclusive em `/api/auth/get-session`, sem requisição extra para o frontend.
- Coluna `role` em `user`, `text`, não nula, padrão `'user'`, com CHECK restringindo a `'user'` ou `'superuser'`. Gerar a referência com `pnpm auth:generate`, levar a mudança ao grupo de schema `auth`, gerar a migração com `pnpm db:generate` e validar com `pnpm auth:check`.
- `SuperuserAccessService.isSuperuser(user)`: `role === 'superuser'` e `emailVerified`. É a única função que decide quem é superusuário.
- `SuperuserGuard`: exige sessão válida e superusuário (401 sem sessão, 403 sem permissão). É usado em todos os controllers do módulo.

### Concessão e revogação

Uma única regra, `SuperuserRoleService`, é usada pela tela, pelo comando e pelo seed:

- **conceder:** a conta precisa existir e estar confirmada. Conceder a quem já é superusuário não muda nada e não gera erro;
- **revogar:** recusa se for o último superusuário. Pela tela, recusa também se o alvo for quem está pedindo;
- grava o registro de auditoria;
- avisa por e-mail **todos os superusuários** (os confirmados depois da operação, mais quem acabou de ser rebaixado) que alguém foi promovido ou rebaixado, com o e-mail afetado, o autor (e-mail do superusuário, `cli` ou `seed`) e a data. O aviso vale para os três canais: tela, comando e seed;
- uma concessão a quem já é superusuário não muda nada, então não gera auditoria nem aviso (o seed roda várias vezes sem notificar ninguém).

O aviso coletivo é o controle de detecção: uma promoção indevida, por exemplo de alguém que obteve acesso temporário ao servidor, chega na hora à caixa de entrada dos outros superusuários. Uma promoção feita direto no banco não gera aviso, mas aparece na lista de superusuários sem registro de concessão (ver Frontend).

**Seed:** o `InitialSeedService` define `role = 'superuser'` para o usuário inicial, criado agora ou já existente, sem mexer em outras contas.

**Comando:** `src/superuser-cli.ts`, no padrão do `src/seed.ts`:

- usa `NestFactory.createApplicationContext` com um módulo mínimo (configuração, banco, regra de papéis e e-mail) e não é registrado na API;
- é chamado por `pnpm superuser:grant <email>` e `pnpm superuser:revoke <email>`, que compilam e executam `dist/superuser-cli.js`;
- não mostra dados além do e-mail informado e do resultado;
- registra a auditoria com o autor `cli`.

### O que usa o Better Auth e o que é próprio

| Operação | Implementação |
| --- | --- |
| Criar empresa | `auth.api.createOrganization({ body: { name, slug, address, email, userId: dono.id } })`, sem headers (ação de sistema) |
| Atribuir membro | `auth.api.addMember({ body: { userId, organizationId, role } })`, depois de verificar conta confirmada |
| Editar empresa | Repository próprio (Drizzle), reaproveitando `organizationDetailsSchema` e a regra de código imutável |
| Alterar papel do membro | Repository próprio, em transação, garantindo ao menos um dono |
| Remover membro | Repository próprio, em transação, garantindo ao menos um dono |
| Conceder ou revogar superusuário | `SuperuserRoleService`, que atualiza a coluna `role` em transação, com a regra do último superusuário |

As operações de empresa próprias são uma exceção à regra do `AGENTS.md` do backend de não duplicar fluxos de membros e papéis. Ela se justifica porque o Better Auth não oferece essas operações para quem não é membro. A exceção será registrada no `AGENTS.md`, e as regras do plugin serão reproduzidas e testadas:

- papéis válidos: `owner`, `admin` e `member`;
- a empresa nunca fica sem dono;
- o código (`slug`) não muda.

Os hooks do Better Auth não rodam nessas operações. Os efeitos deles precisam ser chamados explicitamente, como o e-mail de alteração de cargo do `afterUpdateMemberRole`.

### Notificações e auditoria

- E-mail ao usuário afetado quando:
  - é atribuído a uma empresa;
  - é removido dela;
  - tem o papel alterado;
  - ganha ou perde a condição de superusuário (neste caso, o aviso vai também a todos os superusuários, como descrito em Concessão e revogação).

  O envio usa o `AuthEmailsService`, no padrão dos e-mails atuais: não bloqueia a operação e não registra destinatários nem conteúdo.
- Tabela `superuser_audit_log`:
  - colunas: `id` (`uuidv7()`), autor (e-mail do superusuário, ou `cli` e `seed`), ação, empresa, usuário afetado, detalhes em `jsonb` sem dados sensíveis, `createdAt`;
  - gravada na mesma transação da operação quando ela for própria, e logo depois quando ela usar o Better Auth;
  - apenas consultável nesta etapa. Uma tela de histórico fica para depois.

### Rotas do backend

Módulo `src/modules/superuser/`. Todas as rotas usam `SuperuserGuard` e `Cache-Control: private, no-store` e declaram o schema de resposta no contrato (`openapi.json`):

| Rota | Uso |
| --- | --- |
| `GET /superuser/organizations` | Lista as empresas, com busca por nome ou código e o número de membros |
| `GET /superuser/organizations/:id` | Cadastro da empresa e membros (dados restritos de usuário e papel) |
| `POST /superuser/organizations` | `{ name, slug, address?, email?, ownerEmail }`: cria a empresa com o dono |
| `PATCH /superuser/organizations/:id` | `{ name?, address?, email? }`: edita a empresa |
| `POST /superuser/organizations/:id/members` | `{ email, role }`: atribui um usuário confirmado |
| `PATCH /superuser/organizations/:id/members/:memberId` | `{ role }`: altera o papel |
| `DELETE /superuser/organizations/:id/members/:memberId` | Remove o membro (204) |
| `GET /superuser/users` | Lista os usuários, com busca por nome ou e-mail, paginação, vínculos e indicação de superusuário |
| `GET /superuser/superusers` | Lista todos os superusuários: dados permitidos do usuário, e-mail confirmado, data e autor da última concessão (da auditoria, ou nulo se não houver registro) |
| `PUT /superuser/users/:id/superuser` | Concede superusuário (idempotente) |
| `DELETE /superuser/users/:id/superuser` | Revoga superusuário (204) |

Erros previsíveis têm código e mensagem próprios:

- usuário não encontrado ou com conta não confirmada;
- usuário que já é membro;
- código de empresa em uso;
- tentativa de deixar a empresa sem dono;
- limite de membros atingido;
- tentativa de revogar a si mesmo;
- tentativa de revogar o último superusuário.

### Frontend

- Área `app/(private)/superusuario/`, com `layout.tsx` que chama `requireSuperuser()`. A função fica em `lib/auth-server.ts`, segue o padrão do `requireSession()` e redireciona quem não é superusuário. Cada página também chama a verificação, como exige o `AGENTS.md`. A área não depende de empresa ativa.
- `role` no `sessionSchema` (padrão `'user'`), com um utilitário `isSuperuser(session)` para a interface. Ele só decide a exibição; quem autoriza é sempre o backend.
- Abas no cabeçalho (`header-tabs-config.ts`): **Empresas** (`/superusuario`), **Usuários** (`/superusuario/usuarios`) e **Superusuários** (`/superusuario/superusuarios`).
- Item **Superusuário** na sidebar, visível só para superusuários. Esconder o item não autoriza nada: o backend revalida.
- Telas:
  - **Empresas:** `DataTable` com busca; modal "Nova empresa" (nome, código, endereço, e-mail e e-mail do dono).
  - **Detalhe da empresa** (`/superusuario/empresas/[id]`): cadastro editável com `EntityTimestamps`; lista de membros com "Adicionar membro" (e-mail e papel), alteração de papel e remoção com `ConfirmDialog` destrutivo.
  - **Usuários:** `DataTable` com busca, mostrando apenas os campos permitidos, os vínculos e um selo de superusuário.
  - **Superusuários:** lista de todos os superusuários, com nome, e-mail, situação do e-mail (um superusuário não confirmado aparece como "sem acesso até confirmar o e-mail"), data e autor da última concessão. Quem não tem registro de concessão aparece destacado como "sem registro de concessão", sinal de alteração feita fora do sistema, direto no banco.
    - Ação "Adicionar superusuário" (por e-mail), com `ConfirmDialog` `warning`.
    - Ação "Remover superusuário" em cada linha, com `ConfirmDialog` `destructive`, avisando que todos os superusuários serão notificados. Na própria linha, e na do último superusuário, a ação fica bloqueada com `blockedReason`.
- Os modais são carregados sob demanda (`next/dynamic` com `useOpenedOnce`). Os schemas de resposta usam `apiContract`. O cache do React Query é separado por usuário.

## Tarefas

### Backend

- [ ] Campo `role` em `user.additionalFields` (`input: false`), coluna e CHECK no grupo `auth`, migração (`auth:generate`, `db:generate`, `auth:check`).
- [ ] `SuperuserAccessService.isSuperuser` e `SuperuserGuard`.
- [ ] `SuperuserRoleService` (conceder e revogar, com as regras de conta confirmada, de não revogar a si mesmo e de manter ao menos um superusuário), com auditoria e e-mail.
- [ ] Seed: o usuário inicial vira superusuário em toda execução, sem marcar o e-mail como confirmado.
- [ ] Comando `src/superuser-cli.ts` com os scripts `superuser:grant` e `superuser:revoke`; mensagens de uso e de erro sem detalhes do banco.
- [ ] `allowUserToCreateOrganization: false` e conferir se o seed continua criando as empresas iniciais.
- [ ] Tabela `superuser_audit_log` no grupo de schema adequado, com migração.
- [ ] Repository do superusuário: listagem e detalhe de empresas, listagem de usuários com campos restritos, edição de empresa e alteração ou remoção de membro em transação, com a regra de ao menos um dono.
- [ ] Service de empresas com as regras:
  - conta confirmada;
  - membro duplicado;
  - papel válido;
  - código imutável;
  - último dono;
  - e-mails ao usuário afetado;
  - auditoria.
- [ ] Controllers com as rotas acima, DTOs Zod e schemas de resposta. Rodar `pnpm openapi:export`.
- [ ] E-mails de atribuição, remoção e alteração de papel ao usuário afetado, e o aviso de promoção ou rebaixamento a todos os superusuários, no `AuthEmailsService`.
- [ ] Rota `GET /superuser/superusers`, com a data e o autor da última concessão vindos da auditoria.
- [ ] Testes unitários:
  - guard: usuário comum; superusuário com conta não confirmada; revogação vale na requisição seguinte;
  - papéis: concessão idempotente; conta não confirmada; revogar a si mesmo; último superusuário;
  - empresas: membro duplicado; último dono; código imutável;
  - comando: e-mail inexistente; uso incorreto.
- [ ] Testes e2e:
  - 401 sem sessão e 403 para usuário comum em todas as rotas;
  - fluxo completo de empresa (criação, atribuição, alteração de papel e remoção);
  - concessão e revogação de superusuário, com o aviso enviado a todos os superusuários (inclusive o rebaixado) e nenhum aviso quando a concessão não muda nada;
  - listagem de superusuários, incluindo um promovido direto no banco, sem registro de concessão;
  - rota nativa de criação de empresa recusada para usuário comum;
  - `role` não pode ser definido por `/sign-up/email` nem `/update-user`.
- [ ] Atualizar o `backend-nestjs/AGENTS.md`:
  - papel `role` e as três formas de concessão;
  - exceção às operações nativas de membros;
  - campos de usuário permitidos;
  - auditoria obrigatória.

  Atualizar também o `README.md` com os comandos e as rotas.

### Frontend

- [ ] `role` no `sessionSchema`, `isSuperuser(session)` e `requireSuperuser()` em `lib/auth-server.ts`.
- [ ] `features/superuser/`: schemas com `apiContract`, services, hooks do React Query e colunas das tabelas.
- [ ] Layout, abas e item da sidebar condicionados ao superusuário.
- [ ] Telas de empresas, detalhe da empresa, usuários e superusuários (com adicionar e remover superusuário), com os modais carregados sob demanda.
- [ ] Testes dos schemas e utilitários em `test/*.test.mjs`.
- [ ] Atualizar o `README.md` (rotas) e o `frontend-nextjs/AGENTS.md`, se surgir algum padrão novo.

### Validação

- [ ] Backend: `pnpm lint`, `pnpm build`, `pnpm test` e `pnpm test:e2e`. Frontend: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm test:e2e`.
- [ ] Conferir no navegador com um superusuário e com um usuário comum: visibilidade do item da sidebar, redirecionamento da área, as operações com as confirmações e o bloqueio de revogar a si mesmo.

## Fora do escopo

- Criar contas de usuário, editar dados pessoais, trocar senhas, excluir ou banir usuários e entrar na conta de outro usuário.
- Excluir empresas.
- Acesso do superusuário aos dados operacionais das empresas (taxas e domínios futuros). Se for necessário, cada domínio ganha rotas de leitura próprias nesta área, sem afrouxar o `OrganizationAccessService`.
- Tela de histórico da auditoria.
- Autenticação em dois fatores para superusuários (plugin `twoFactor`). Recomendada como próximo passo, porque essas são as contas mais valiosas do sistema.

## Critério de conclusão

- Depois de `pnpm db:seed`, o usuário inicial acessa a área do superusuário assim que confirma o e-mail; antes disso, não tem acesso.
- `pnpm superuser:grant <email>` dá acesso a uma conta confirmada, e `pnpm superuser:revoke <email>` o retira na requisição seguinte. O comando recusa conta inexistente ou não confirmada e a revogação do último superusuário.
- Pela tela, um superusuário concede e revoga a condição de outra conta, e não consegue revogar a própria.
- Toda promoção ou rebaixamento, pela tela, pelo comando ou pelo seed, avisa por e-mail todos os superusuários.
- A aba Superusuários lista todos os superusuários, com a última concessão, e destaca quem foi promovido sem registro.
- Um usuário comum:
  - não vê o item da sidebar;
  - é redirecionado ao abrir `/superusuario`;
  - recebe 403 em todas as rotas `/superuser/*`;
  - não consegue definir `role` pelo cadastro nem pelo `/update-user`;
  - não consegue criar empresa pela rota nativa.
- O superusuário:
  - cria uma empresa com um dono confirmado;
  - edita os dados dela;
  - atribui um membro confirmado;
  - altera o papel desse membro;
  - remove o membro.

  Cada operação gera um registro de auditoria e notifica o usuário afetado.
- Atribuir uma conta não confirmada ou remover o último dono é recusado com mensagem clara.
- Nenhuma resposta da área expõe sessões, IP, user agent, contas, tokens ou hash de senha.
