# Backend NestJS

NestJS em TypeScript ESM/NodeNext, com PostgreSQL e Prisma ORM 7, validação Zod nativa (Standard Schema), Swagger, Scalar e Better Auth com o plugin Organization. O backend recebe apenas JSON: imagens são enviadas e lidas diretamente no S3. Regras de código para agentes: [AGENTS.md](AGENTS.md).

## Iniciar

Requisitos: Node.js 22.18+, pnpm 12, PostgreSQL 15+ (o `docker-compose.yml` usa o 18, a versão recomendada) e um bucket S3 privado (ou compatível com URLs assinadas). O 15 é a versão mais antiga ainda com correções de segurança (até novembro de 2027), e os testes de integração rodam nela e no 18.

```sh
pnpm install           # na raiz do repositório (workspace pnpm); gera o Prisma Client em src/generated/
cp .env.example .env   # DATABASE_URL, S3_*, BETTER_AUTH_URL, BETTER_AUTH_SECRET, FRONTEND_URL, SMTP_*, INITIAL_*
pnpm db:migrate        # confira o banco de destino antes
pnpm db:seed           # opcional: dados iniciais
pnpm start:dev
```

O ambiente é validado em `src/shared/config/env.ts`. `BETTER_AUTH_SECRET` precisa de pelo menos 32 caracteres (gere com `openssl rand -base64 48`). Sem `S3_KEY_ID`/`S3_KEY_SECRET`, o SDK usa a cadeia padrão AWS. `FRONTEND_URL` define a origem do CORS e a base dos links de e-mail; `EXTRA_FRONTEND_ORIGINS` (opcional, separada por vírgulas) acrescenta origens aceitas pelo CORS e pelo Better Auth, como `http://localhost:3001`. `INITIAL_*` só são exigidas pelo seed. Variáveis JWT legadas são opcionais e não usadas.

Em `http://localhost:5000`:

- Scalar: `/docs` (fontes API e Auth); Swagger UI: `/swagger`; OpenAPI: `/openapi.json`
- Better Auth: `/api/auth/reference` e `/api/auth/open-api/generate-schema`

## Comandos

```sh
pnpm build
pnpm lint
pnpm test          # unitários em test/unit/
pnpm test:e2e      # HTTP em test/e2e/, Better Auth em memória e S3 simulado; confere o openapi.json
pnpm openapi:export # regrava openapi.json, o contrato consumido pelo frontend
pnpm test:integration # PostgreSQL real via Testcontainers (exige Docker): restrições, concorrência, busca e seeds
pnpm prisma:generate  # regenera o Prisma Client após alterar prisma/schema/
pnpm db:generate   # cria a migração (sem aplicar) a partir de prisma/schema/; revise o SQL
pnpm db:migrate    # prisma migrate deploy no DATABASE_URL (não roda no startup)
pnpm db:studio
pnpm db:seed       # build + src/seed.ts
pnpm superuser:grant <email>   # build + concede superusuário a uma conta confirmada
pnpm superuser:revoke <email>  # build + revoga (nunca o último superusuário)
pnpm auth:generate # referência em auth.generated.prisma (ignorada pelo Git)
pnpm auth:check    # valida o schema Prisma contra o que o Better Auth grava, sem consultar o banco
```

### Contrato da API

`openapi.json` é o documento OpenAPI das rotas Nest, versionado como contrato com o frontend (que gera tipos a partir dele). O teste `test/e2e/openapi-contract.e2e-spec.ts` falha quando:

- uma rota não declara o schema da resposta de sucesso (`@ApiOkResponse`/`@ApiCreatedResponse` com `standardSchema`, ou `@ApiNoContentResponse` com `@HttpCode(204)`). Rotas fora do contrato usam `@ApiExcludeEndpoint`/`@ApiExcludeController`;
- o arquivo difere do documento gerado. Rode `pnpm openapi:export` e versione o resultado.

As rotas do Better Auth (`/api/auth/*`) não entram neste arquivo.

## Banco de dados (Prisma)

- Schema em vários arquivos em `prisma/schema/` (um por domínio), configuração em `prisma.config.ts` e migrações em `prisma/migrations/`. O cliente é gerado em `src/generated/prisma/` (ignorado pelo Git) no `pnpm install` e por `pnpm prisma:generate`.
- A aplicação acessa o banco pelo `PrismaService` (driver adapter `@prisma/adapter-pg`). IDs são UUIDv7 gerados pelo Prisma (`@default(uuid(7))`); papéis, ações de auditoria e situação das imagens são enums do PostgreSQL.
- Restrições que o schema do Prisma não expressa ficam só nas migrações: as `check` de formato (CPF ou CNPJ e telefone conforme o tipo do cliente, inscrição estadual, CEP, UF, número), de metadados das imagens prontas e de taxas não vazias. `pnpm test:integration` confere cada uma num PostgreSQL real, assim como o índice único parcial do documento do cliente e a chave estrangeira composta entre bandeira e provedor da mesma empresa, declarados no schema.
- Regras que dependem de outras linhas (último proprietário, último superusuário, exclusão de conta, reordenação de bandeiras e seeds) rodam em transação `Serializable`, repetida até três vezes em conflito (`runSerializable`, `src/shared/database/transactions.ts`).

### Linha de base `0_init`

`0_init` cria o banco inteiro: o SQL gerado por `prisma migrate diff --from-empty --to-schema prisma/schema --script`, mais as `check`. Ela juntou, em 12/12/2026, as migrações `0_init` (o banco deixado pelo Drizzle), `1_prisma_native` e `2_foreign_address`, e não usa `uuidv7()`, por isso o PostgreSQL 15 basta.

Num banco criado antes dessa junção, o histórico do Prisma ainda lista as três migrações antigas. Confira que o banco já está igual ao schema e troque o histórico pela nova linha de base, sem mexer nas tabelas:

```sh
pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema --exit-code   # deve responder "No difference detected."
echo 'DELETE FROM _prisma_migrations;' | pnpm exec prisma db execute --stdin
pnpm exec prisma migrate resolve --applied 0_init
```

Um banco ainda no formato do Drizzle precisa antes das migrações antigas: siga o README do commit `8eda8b42` (seção "Migração de um banco criado pelo Drizzle") e depois os passos acima.

## Autenticação e organizações

Better Auth com adaptador Prisma e sessões por cookie, montado em `/api/auth/*` antes dos parsers do Nest (`setupHttp`, `bodyParser: false`). CORS aceita cookies de `FRONTEND_URL`; verificações de origem e CSRF ficam ativas. Papéis padrão do plugin: `owner`, `admin` e `member`. Nenhum usuário cria organizações pela rota nativa (`allowUserToCreateOrganization: false`): empresas são criadas pela área do superusuário.

- Sessões duram 2 horas (`expiresIn: 7200`) e são renovadas a cada validação (`updateAge: 0`), com `Set-Cookie` inclusive nas rotas com `AuthGuard`.
- O e-mail verificado é obrigatório para entrar e para aceitar convites, inclusive para o usuário do seed (no primeiro acesso, use "Reenviar e-mail" no login).
- Não há guard global: rotas privadas usam `AuthGuard`. Operações por empresa validam o vínculo no banco a cada requisição, então um membro removido perde o acesso na requisição seguinte.

Principais rotas nativas (contratos completos na documentação do Better Auth): `sign-up/email`, `sign-in/email`, `get-session`, `sign-out`, `send-verification-email`, `update-user` e `organization/{list,set-active,get-full-organization,update,list-members,invite-member,accept-invitation,update-member-role,remove-member}`.

### E-mails de autenticação

Confirmação de conta, redefinição de senha, convite e alteração de cargo usam o `AuthEmailsService` (`src/modules/auth/`) sobre o `EmailModule`, com templates em `src/shared/email/templates/` (HTML e texto puro). Todos os links apontam para `FRONTEND_URL`.

- Confirmação e redefinição são enviadas em segundo plano, para não revelar pelo tempo de resposta se o e-mail existe. Reenvios da confirmação para o mesmo endereço são ignorados por 60 segundos.
- A alteração de cargo avisa o membro pelo hook `afterUpdateMemberRole`, em segundo plano; falhas de SMTP só são registradas.
- O convite é enviado no hook `afterCreateInvitation` (o Better Auth descarta erros de `sendInvitationEmail`): se o SMTP falhar, quem convida recebe 502 `INVITATION_EMAIL_FAILED`. Para reenviar, convide o mesmo e-mail de novo; `resend: true` é recusado.

## E-mail (Nodemailer/SMTP)

`EmailModule` (`src/shared/email/`) exporta `EmailService` para outros módulos; não há rota HTTP de envio. `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` e `SMTP_FROM` são preenchidos juntos; `SMTP_PORT`/`SMTP_SECURE` têm padrão 465/true (TLS direto) e, na porta 587, use `SMTP_SECURE=false` (STARTTLS obrigatório). Sem configuração, a aplicação inicia e o envio retorna `ServiceUnavailableException`.

`send({ to, subject, text?, html?, cc?, bcc?, replyTo? })` aceita até 50 destinatários e retorna o Message-ID. Destinatário rejeitado ou falha de transporte retornam `BadGatewayException`, sem expor dados. Não há idempotência nem reenvio automático.

## Imagens no S3

Fluxo das fotos de perfil (`/user-images`, exige sessão, sem empresa; o proprietário é sempre o usuário da sessão):

1. `POST /user-images/upload-url` com `{ "key": "user-image" }`. A API cria o registro `pending` com ID UUIDv7 (gerado pelo Prisma) e chave `user-image/<userId>/<id>`; a resposta traz `id`, `key`, `url`, `method: "PUT"`, `headers` e `expiresIn`.
2. `PUT` dos bytes direto na URL, com os headers retornados e o `Content-Type` do arquivo. Com `S3_USE_CONDITIONAL_UPLOAD=true` (padrão), a URL exige `If-None-Match: *` e um reenvio retorna 412.
3. `POST /user-images/:id/complete` valida tipo (JPEG, PNG, WebP ou GIF) e tamanho (`MAX_IMAGE_SIZE_BYTES`, padrão 10 MiB) via `HeadObject` e marca `ready`. É idempotente; falhas mantêm o registro pendente.
4. `POST /user-images/:id/attach` (até 1 hora após a criação) atualiza o perfil pelo `updateUser` do Better Auth, com a URL estável `<FRONTEND_URL>/user-images/:id`, nunca uma URL assinada. `DELETE /user-images/current` remove a foto.
5. `GET /user-images/:id/download-url` retorna uma URL GET válida por 12 horas.

A foto anterior só é excluída após o perfil ser atualizado e se nenhum usuário a referenciar. Após cada vínculo bem-sucedido, uma limpeza restrita ao usuário remove fotos sem vínculo com mais de 24 horas; falhas são registradas e tentadas de novo no próximo envio. O backend não inspeciona os bytes: verificação de conteúdo ou antivírus fica fora dele.

Imagens de empresa ficam no módulo `images` (`/images`), com prefixos em `src/shared/storage/image-keys.ts` (nenhum habilitado ainda) e vínculo com a organização ativa.

### Configuração do bucket

Mantenha o Block Public Access. A identidade da API precisa de `s3:PutObject`, `s3:GetObject` (também usado pelo `HeadObject`) e `s3:DeleteObject` em `user-image/*` e `images/*`. URLs expiram em `S3_URL_TTL_SECONDS` (padrão 300, máximo 3600). CORS do bucket para desenvolvimento:

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type", "if-none-match", "x-amz-*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 300
  }
]
```

Para S3 compatível local, use `S3_ENDPOINT` e `S3_FORCE_PATH_STYLE=true`. Na Magalu Cloud, que não suporta PUT condicional (retorna 501), configure também `S3_USE_CONDITIONAL_UPLOAD=false`.

## Empresas

`GET /organizations` (sessão obrigatória) retorna `[{ id, name, slug, role }]` das empresas do usuário, com `Cache-Control: private, no-store`. Dados, membros, cargos e convites usam as rotas nativas do plugin Organization; o `slug` é imutável. E-mail e endereço (até 500 caracteres) são campos adicionais da tabela `organization`.

## Superusuário

O papel global fica na coluna `user.role` (`user` ou `superuser`), exposto na sessão como `user.role`. É superusuário quem tem o papel **e** o e-mail confirmado; o `SuperuserGuard` relê a sessão do banco a cada requisição, então conceder ou revogar vale na seguinte. O campo tem `input: false`: o cadastro grava sempre `user`, e o `/update-user` recusa o campo.

O papel é concedido de três formas, todas pela mesma regra (`SuperuserRolesService`):

1. **Seed:** o usuário inicial (`INITIAL_USER_EMAIL`) recebe o papel em todo `pnpm db:seed`; o acesso só vale depois de confirmar o e-mail.
2. **Área do superusuário:** concede a contas confirmadas e revoga, menos a si mesmo.
3. **Linha de comando:** `pnpm superuser:grant <email>` e `pnpm superuser:revoke <email>` (`src/superuser-cli.ts`, fora da API).

Nenhuma forma remove o último superusuário. Toda concessão ou revogação efetiva grava a auditoria e avisa por e-mail **todos** os superusuários (incluindo quem foi rebaixado); repetir uma concessão não muda nada nem avisa ninguém.

Rotas (todas com `SuperuserGuard`: 401 sem sessão, 403 sem o papel; `Cache-Control: private, no-store`):

| Método | Rota                                             | Uso                                                                                                       |
| ------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| GET    | `/superuser/organizations?search=`               | Empresas com o número de membros                                                                          |
| GET    | `/superuser/organizations/:id`                   | Cadastro e membros (usuário com `id`, `name`, `email`, `emailVerified`)                                   |
| POST   | `/superuser/organizations`                       | `{ name, slug, email, address, ownerEmail }`: cria com o dono confirmado                                  |
| PATCH  | `/superuser/organizations/:id`                   | `{ name?, email?, address? }`; o código é imutável                                                        |
| POST   | `/superuser/organizations/:id/members`           | `{ email, role }`: adiciona conta confirmada, sem convite                                                 |
| PATCH  | `/superuser/organizations/:id/members/:memberId` | `{ role }`; a empresa sempre mantém um `owner`                                                            |
| DELETE | `/superuser/organizations/:id/members/:memberId` | Remove o membro (204); nunca o último `owner`                                                             |
| GET    | `/superuser/users?search=&status=&page=`         | Contas com dados restritos, vínculos, superusuário e `deletedAt`; `status` é `all`, `active` ou `deleted` |
| DELETE | `/superuser/users/:id`                           | Exclusão lógica (204); encerra as sessões                                                                 |
| POST   | `/superuser/users/:id/restore`                   | Restaura a conta como usuário comum (204)                                                                 |
| GET    | `/superuser/superusers`                          | Superusuários com a última concessão (nula se feita fora do sistema)                                      |
| PUT    | `/superuser/superusers`                          | `{ email }`: concede (204, idempotente)                                                                   |
| DELETE | `/superuser/superusers/:id`                      | Revoga (204)                                                                                              |

Criar empresa e adicionar membro usam ações de sistema do Better Auth (`auth.api.createOrganization`/`addMember` sem headers). Editar empresa, alterar cargo e remover membro são próprios, porque o plugin só os oferece a membros da empresa; rodam em transação `Serializable`, que impede duas operações simultâneas de deixarem a empresa sem proprietário. Erros previsíveis devolvem `code` (`USER_NOT_VERIFIED`, `ALREADY_MEMBER`, `LAST_OWNER`, `LAST_SUPERUSER`, `SUPERUSER_SELF_REVOKE`...). O membro afetado recebe e-mail em cada operação. Todas as operações ficam em `superuser_audit_log` (autor, ação, empresa, usuário afetado e detalhes sem dados sensíveis).

### Exclusão lógica de contas

Excluir uma conta grava `user.deleted_at` e `user.deleted_by` (id do superusuário, sem chave estrangeira) e mantém dados, vínculos, autoria e auditoria. A conta perde o acesso assim:

- as sessões são apagadas depois do commit da exclusão;
- o hook `databaseHooks.session.create.before` recusa novas sessões com `403` e `code: 'ACCOUNT_DELETED'` (login, login automático após confirmar o e-mail e redefinição de senha);
- redefinição de senha e reenvio de confirmação não enviam e-mail, com a mesma resposta;
- convites para o e-mail são recusados (`USER_DELETED`), assim como criar empresa, adicionar membro e conceder superusuário pela área.

A exclusão é recusada para a própria conta (`SELF_DELETE`), para quem é o único proprietário ativo de alguma empresa (`LAST_OWNER`, com os nomes das empresas) e para o último superusuário ativo (`LAST_SUPERUSER`). Excluir um superusuário revoga o papel na mesma transação e avisa todos os superusuários; a restauração devolve a conta como usuário comum. Contas excluídas não contam como proprietárias nem como superusuárias. O e-mail continua ocupado: quem quiser voltar é restaurado. A pessoa recebe e-mail na exclusão e na restauração.

## Autoria dos registros

Empresas, vínculos, provedores e bandeiras de taxas, clientes e seus endereços guardam `created_by` e `updated_by`; imagens, só `created_by`. As colunas têm o id do usuário da sessão, sem chave estrangeira, e não aparecem nas respostas da API. Ficam nulas nas linhas anteriores à autoria e nas ações do seed e da linha de comando, registradas em `superuser_audit_log`. A empresa ganhou também `updated_at`.

| Operação                                                | Autor gravado                    |
| ------------------------------------------------------- | -------------------------------- |
| Criar empresa e adicionar membro (área do superusuário) | o superusuário, via `runAsActor` |
| Editar empresa (proprietário ou superusuário)           | quem editou                      |
| Alterar cargo (proprietário ou superusuário)            | quem alterou                     |
| Aceitar convite                                         | quem convidou                    |
| Criar, editar e reordenar taxas; enviar imagem          | o usuário da sessão              |
| Cadastrar, editar e excluir clientes                    | o usuário da sessão              |

## Taxas de cartão

Catálogo por empresa: `tax_providers` (provedores, nome único por empresa, logo SVG opcional) e `tax_brands` (bandeiras com `channel`, `display_order`, logo SVG opcional e `rates` em JSONB `[{ installments, ratePercent }]`). Chaves estrangeiras compostas impedem relacionar registros de empresas diferentes. Provedores com bandeiras não podem ser excluídos.

| Método | Rota                                    | Uso                                                        |
| ------ | --------------------------------------- | ---------------------------------------------------------- |
| GET    | `/card-fees`                            | Bandeiras e taxas da empresa ativa (calculadora)           |
| GET    | `/card-fees/catalog`                    | `{ providers, brands }`, incluindo provedores sem bandeira |
| POST   | `/card-fees/providers`                  | Cria provedor `{ name, logo }`                             |
| PATCH  | `/card-fees/providers/:id`              | Edita provedor                                             |
| DELETE | `/card-fees/providers/:id`              | Remove provedor sem bandeiras                              |
| POST   | `/card-fees/brands`                     | Cria bandeira com a lista completa de taxas                |
| PATCH  | `/card-fees/brands/:id`                 | Edita bandeira e substitui as taxas                        |
| PATCH  | `/card-fees/providers/:id/brands/order` | Reordena `{ brandIds }`                                    |
| DELETE | `/card-fees/brands/:id`                 | Remove bandeira                                            |

Percentuais são strings com duas casas, de `0.00` a `99.99`. Não envie `organizationId`: a empresa vem da sessão validada, e só owner/admin alteram dados.

## Clientes

Cadastro por empresa: `customers`, pessoa física (`type: 'person'`: nome, CPF, celular, e-mail e data de nascimento opcionais) ou jurídica (`type: 'company'`: razão social, CNPJ, telefone fixo ou celular, nome fantasia, inscrição estadual e e-mail opcionais), e `customer_addresses` (no máximo um endereço por cliente, removido junto com ele; no Brasil ou no exterior). Qualquer membro busca, cadastra e edita; só owner/admin excluem.

| Método | Rota             | Uso                                                                   |
| ------ | ---------------- | --------------------------------------------------------------------- |
| GET    | `/customers`     | Busca paginada `?search=&page=` (20 por página, `page` a partir de 0) |
| GET    | `/customers/:id` | Detalhe com endereço, datas e autores                                 |
| POST   | `/customers`     | Cadastra (corpo discriminado por `type`)                              |
| PATCH  | `/customers/:id` | Edita o cliente e substitui o endereço (`address: null` o remove); não troca o tipo (`400 CUSTOMER_TYPE_CHANGE`) |
| DELETE | `/customers/:id` | Exclusão lógica (204), só owner/admin                                 |

- **Normalização:** o DTO grava nome, razão social e nome fantasia em maiúsculas (`pt-BR`, com acentos); CPF, telefone, CEP e inscrição estadual só com dígitos (a inscrição vazia, nula ou ausente vira `ISENTO`, obrigatória na pessoa jurídica); e o CNPJ só com letras maiúsculas e dígitos, aceitando a entrada com máscara. O banco confirma o formato com `check` (`customers_type_check` e `customers_state_registration_check`). Os campos que não valem no tipo ficam nulos.
- **Validação:** CPF pelos dígitos verificadores (`src/shared/validation/cpf.ts`, sem sequências repetidas); CNPJ numérico ou alfanumérico (IN RFB 2.229/2024) pelos verificadores calculados com o código ASCII menos 48 (`src/shared/validation/cnpj.ts`); na pessoa física, só celular brasileiro com DDD válido e 9 na frente; na jurídica, também fixo de 10 dígitos; UF da lista das 27; data de nascimento entre 1900 e hoje no fuso de São Paulo. O e-mail é opcional e pode repetir. O endereço vem completo ou nulo (não informado), e `number: null` indica "sem número".
- **Endereço no exterior:** `country` preenchido indica endereço fora do Brasil; aí código postal (texto livre), bairro e estado/província são opcionais. Com `country` nulo ou ausente, CEP, bairro e UF são obrigatórios. A CHECK `customer_addresses_location_check` garante as duas regras no banco.
- **CPF/CNPJ único por empresa** entre os clientes não excluídos (índice parcial em `document`). A repetição, inclusive em corrida, devolve `409` com `code: 'CUSTOMER_DOCUMENT_TAKEN'` e o `customerId` existente.
- **Busca por "contém":** ignora acentos e caixa. O nome é procurado em `search_name` (nome e nome fantasia sem acentos e em minúsculas, gravado pela aplicação) e o e-mail com `contains` sem diferenciar caixa. Um termo sem espaços, com ao menos 3 letras ou dígitos e algum dígito, também procura no documento, reduzido a letras maiúsculas e dígitos ("12.abc" procura "12ABC"); um termo só com dígitos e pontuação procura também no telefone. `%`, `_` e `\` valem como texto.
- **Exclusão lógica** (`deleted_at`/`deleted_by`): as futuras ordens de serviço vão referenciar o cliente. O excluído some das rotas, e o CPF ou CNPJ fica livre para novo cadastro.
- **Dados pessoais:** todas as rotas respondem com `Cache-Control: private, no-store`, e os dados não vão para logs nem para a auditoria.

## Seeds

`pnpm db:seed` compila e executa `src/seed.ts`, que roda em sequência, cada um em sua transação:

1. Dados iniciais: usuário (`INITIAL_USER_*`, senha de 8 a 128 caracteres), empresa (`INITIAL_ORGANIZATION_*`) com o usuário como `owner` e "Outra Empresa" como `member`.
1. Superusuário: o usuário inicial recebe o papel `superuser` (com auditoria e aviso aos superusuários na primeira vez).
1. Taxas: provedor InfinitePay com três bandeiras e 36 taxas em cada empresa.

Reexecutar preserva contas, senhas, empresas, bandeiras e taxas existentes, criando apenas o que falta. Aplique as migrações antes; o seed não aplica migrações.

Referências: [NestJS Standard Schema](https://docs.nestjs.com/techniques/validation), [Prisma ORM](https://www.prisma.io/docs/orm), [Prisma com driver adapters](https://www.prisma.io/docs/orm/overview/databases/database-drivers), [Better Auth Prisma](https://better-auth.com/docs/adapters/prisma), [Organization](https://better-auth.com/docs/plugins/organization), [S3 presigned uploads](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html), [Nodemailer SMTP](https://nodemailer.com/smtp).
