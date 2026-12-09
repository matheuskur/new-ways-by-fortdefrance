# 09 — Autoria dos registros (`created_by` e `updated_by`)

> **Concluído em 2026-12-08.** Autoria gravada pelo backend em empresas, vínculos, taxas e imagens, sem exibição no frontend. Desvios registrados no fim do arquivo.

**Prioridade:** média · **Esforço:** médio (1 a 2 dias) · **Depende de:** plano 08 (superusuário), já concluído

## Objetivo

Registrar quem criou e quem alterou por último as entidades de negócio, com as colunas `created_by` e `updated_by`. Escopo apenas do backend: nada é exibido no frontend por enquanto, e as respostas da API não mudam.

## Decisões

- **Tipo:** `text`, com o id do usuário (o Better Auth usa ids em texto). **Sem chave estrangeira**: o registro sobrevive à exclusão ou anonimização da conta e não trava exclusões. São registros importantes, então nenhuma rotina apaga ou reescreve esses valores; só a próxima alteração substitui o `updated_by`.
- **Nulo** só em dois casos: linhas anteriores à migração e ações sem usuário (seed e linha de comando). Ações de sistema continuam identificadas na `superuser_audit_log`, que guarda o histórico completo. As novas colunas guardam apenas a criação e a última alteração.
- **Criação:** `created_by` e `updated_by` recebem o mesmo autor, como `created_at` e `updated_at`.
- **Origem do autor:** sempre a sessão validada no backend (`session.user.id`), nunca o corpo da requisição. Os campos não entram nos DTOs de entrada.
- **Superusuário:** quando ele age numa empresa, o autor é o próprio superusuário, não o proprietário.
- **Respostas da API:** os mappers não expõem as colunas. Assim o `openapi.json` e o contrato do frontend ficam iguais. Expor fica para quando houver exibição.

## Entidades

| Tabela | `created_by` | `updated_by` | Observação |
| --- | --- | --- | --- |
| `organization` | sim | sim | Acrescentar também `updated_at`, que não existe. Campos do Better Auth (`additionalFields` com `input: false`). |
| `member` | sim | sim | Quem adicionou e quem alterou o cargo por último. Remoção apaga a linha; o registro dela fica na auditoria (superusuário) ou em nenhum lugar (fluxo do proprietário, ver "Fora do escopo"). |
| `tax_providers` | sim | sim | Repositório de taxas. |
| `tax_brands` | sim | sim | Repositório de taxas. Reordenação também conta como alteração. |
| `images` | sim | não | A imagem não é editada; `markReady` conclui o próprio envio. |

Fora da tabela:

- `user_images`: o autor é sempre o dono (`user_id`).
- `invitation`: já tem `inviter_id`.
- Tabelas de sessão e conta: são do Better Auth.

## Tarefas

### Banco

- [x] Colunas `created_by text` e `updated_by text`, nulas, nas tabelas acima (`images` só com `created_by`), mais `organization.updated_at` (`timestamptz`, padrão `now()`, preenchido com `created_at` nas linhas existentes).
- [x] Gerar a migração com o Drizzle e revisar o SQL. Ela só acrescenta colunas, sem reescrever dados além do `updated_at`.
- [x] Helper `auditColumns()` em `shared/database/schemas/` com as duas colunas, reutilizado nas tabelas próprias. As tabelas do Better Auth declaram as colunas pelo schema delas.

### Better Auth (empresas e vínculos)

- [x] Declarar `createdBy`, `updatedBy` e `updatedAt` em `organization.additionalFields`, e `createdBy` e `updatedBy` em `member.additionalFields`, todos com `input: false`.
- [x] Hooks com o usuário da sessão (`user` recebido pelos hooks, que é quem age):
  - `beforeCreateOrganization`: preencher `createdBy` e `updatedBy`. A criação nativa está fechada, mas o hook evita que um caminho futuro grave sem autor.
  - `beforeUpdateOrganization`: preencher `updatedBy` e `updatedAt` (edição pelo proprietário em `/organization/update`).
  - `beforeAddMember` e `beforeUpdateMemberRole`: preencher o autor do vínculo.
  - `beforeAcceptInvitation` (ou o hook equivalente da 1.7.10): o vínculo criado ao aceitar um convite tem como autor quem convidou (`inviter_id`).
- [x] **Ações de sistema do superusuário.** `createOrganization` e `addMember` rodam sem sessão, e o `user` que chega aos hooks é o proprietário ou o membro, não o superusuário. Para levar o autor certo, usar um contexto por requisição (`AsyncLocalStorage`, por exemplo `ActorContext` em `shared/`): o serviço do superusuário define o autor antes de chamar o Better Auth, e os hooks dão prioridade a ele sobre o `user`. Fazer um teste que garanta que o contexto não vaza entre requisições.
  - Antes de implementar, verificar se uma chamada de servidor consegue gravar campos `input: false` pelo corpo. Se conseguir, o contexto é desnecessário para a criação.

### Repositórios próprios

- [x] **Superusuário** (`superuser.repository.ts`):
  - `updateOrganization`: gravar `updatedBy` e `updatedAt`;
  - `changeMemberRole`: gravar `updatedBy`.
  Os serviços já recebem a sessão.
- [x] **Taxas** (`card-fees.repository.ts` e serviço): passar o id da sessão para criação, edição e reordenação de provedores e bandeiras.
- [x] **Imagens** (`images.repository.ts`): `create` recebe o autor e grava `createdBy`.
- [x] **Seed de taxas** (`card-fees.seed.ts`): deixar nulo, como ação de sistema.
- [x] Tipar a passagem do autor (por exemplo `actorId: string` obrigatório nos métodos de escrita), para o compilador apontar chamadas que esquecerem dele.

### Testes e documentação

- [x] Unitários: cada método de escrita grava o autor e não aceita o campo vindo do corpo.
- [x] E2E com Better Auth real:
  - criação de empresa pelo superusuário grava o superusuário como autor;
  - edição pelo proprietário grava o proprietário;
  - adição de membro e alteração de cargo gravam quem agiu;
  - convite aceito grava quem convidou.
- [x] E2E de taxas e imagens conferindo as colunas no banco.
  - Feito com os testes que já existem: o e2e de taxas confere o autor passado ao repositório, e os unitários de repositório conferem o SQL gerado. Não há e2e com PostgreSQL real neste projeto (plano 04).
- [x] Conferir que o `openapi.json` exportado não mudou, exceto se `updatedAt` da empresa passar a ser exposto (fora deste plano).
- [x] `backend-nestjs/AGENTS.md`: regra "entidades de negócio têm `created_by`/`updated_by` vindos da sessão, sem chave estrangeira; ações de sistema ficam nulas e vão para a auditoria".
- [x] `backend-nestjs/README.md`: descrever as colunas e o contexto de autor.

### Validação

- [x] `pnpm lint`, `pnpm build`, `pnpm test` e `pnpm test:e2e` no backend.
- [x] Migração aplicada no banco local, depois de confirmar o destino, conferindo que as linhas existentes ficam com autor nulo e `organization.updated_at` igual a `created_at`.
  - Aplicada em 2026-12-08 em `localhost:5432/fortdefrance_db`: 2 empresas, 3 vínculos e 6 bandeiras com autoria nula; `updated_at` igual a `created_at` nas empresas.

## Desvios na implementação

- **Helper:** `authorship()` e `creatorOnly()` em `schemas/authorship.ts`, em vez de `auditColumns()`. São funções para cada tabela receber colunas próprias. As tabelas do Better Auth (`organization` e `member`) também usam o helper; o Better Auth só precisa dos campos declarados em `additionalFields`.
- **Campos `input: false`:** confirmado no código do Better Auth 1.7.10 que o corpo descarta esses campos mesmo em chamadas de servidor. Por isso o contexto `runAsActor` (`src/shared/authorship/actor-context.ts`) é necessário na criação de empresa e na adição de membro pelo superusuário.
- **Hooks que não alcançam a autoria:**
  - `beforeUpdateMemberRole` recebe a pessoa alterada, e o adaptador grava só o cargo;
  - `beforeAcceptInvitation` não altera o vínculo criado.
  Os dois casos gravam a autoria no hook `after` global, pelo adaptador do Better Auth, depois da operação bem-sucedida.
- **Sem contexto:**
  - `beforeAddMember` grava autor nulo, porque o `user` recebido é quem entra na empresa;
  - `beforeCreateOrganization` usa o `user` da sessão, que é o criador quando a criação é feita com sessão.
- **`organization.updated_at`:** a migração preenche as linhas existentes com `created_at`. A conversão de `timestamp` para `timestamptz` usa o fuso da sessão do banco. A coluna também tem `$onUpdate` no Drizzle.
- **Respostas:** os campos têm `returned: false` no Better Auth, e os mappers próprios não os incluem. O `openapi.json` exportado ficou igual, e o `auth:check` passa.

## Fora do escopo

- Exibir autoria no frontend ou devolvê-la nas respostas da API.
- Histórico completo de alterações fora da área do superusuário. Remoções de membro pelo proprietário, por exemplo, continuam sem registro de autor. Se for necessário, vira outro plano (auditoria geral).
- Preencher retroativamente o autor das linhas antigas.

## Critério de conclusão

Toda criação ou alteração das entidades listadas, feita por um usuário autenticado, grava o id dele nas colunas, inclusive quando o superusuário age numa empresa. Ações de sistema ficam com valor nulo e seguem registradas na auditoria. Os testes cobrem cada caminho de escrita, e a API pública não muda.
