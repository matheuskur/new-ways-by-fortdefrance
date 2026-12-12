# 12 — Migração do backend de Drizzle para Prisma ORM

> **Concluído em 12/12/2026.** Implementado em `5a2021bb`, `c4113701` e `7deba94d`, já na `develop`. O banco de desenvolvimento foi recriado só com as migrações do Prisma (`migrate reset`) e o schema `drizzle` foi apagado. Outro banco que exista (produção) precisa do `migrate resolve --applied 0_init` descrito no README. O _squash_ da linha de base e os testes na versão mínima (PostgreSQL 15) foram feitos depois, também em 12/12/2026. O CI está no plano 03. Desvios na seção "Desvios da implementação".

**Prioridade:** média · **Esforço:** grande (6 a 9 dias) · **Depende de:** 11 (clientes) concluído e etapa B do plano 04 (PostgreSQL real nos testes), que aqui passa a ser obrigatória

## Objetivo

Trocar o Drizzle pelo Prisma ORM no `backend-nestjs` usando os recursos nativos do Prisma sempre que existirem. Não basta traduzir consultas: onde o código atual depende de SQL, o sistema passa a seguir os padrões recomendados pelo Prisma (relações, `select` tipado, `_count`, transações com nível de isolamento, controle de concorrência por versão e erros `P2xxx`).

O contrato com o frontend (`openapi.json`) não muda.

## Versão-alvo

- **Prisma ORM 7**, a versão estável (GA), com o gerador `prisma-client`, o driver adapter `@prisma/adapter-pg` e o `prisma.config.ts`.
- **Não usar o Prisma 8** (antes chamado Prisma Next). Ele ainda está em Release Candidate, e o adaptador do Better Auth não o suporta ([better-auth#9636](https://github.com/better-auth/better-auth/issues/9636)). Como no npm `prisma` e `@prisma/client` já apontam para o RC 8, **instale fixando `@7`**.
- O Prisma 8 traz `@@check` e índices por expressão. Reavalie quando ele for GA e o Better Auth o suportar (ver "Evoluções").

Referências:

- [Better Auth: adaptador Prisma](https://better-auth.com/docs/adapters/prisma)
- [Prisma 7: recursos sem suporte no schema](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/unsupported-database-features)
- [Prisma 7.4: índices parciais](https://www.prisma.io/blog/prisma-orm-v7-4-query-caching-partial-indexes-and-major-performance-improvements)
- [Changelog do Prisma 8 RC](https://www.prisma.io/changelog/2026-08-02)

## Princípios

1. **Nenhum SQL cru no código da aplicação.** Em `src/` não aparecem `$queryRaw`, `$executeRaw`, `$queryRawUnsafe`, `Prisma.sql` nem TypedSQL. O critério de conclusão verifica isso por `grep`.
2. **SQL só em migrações**, e apenas para o que o schema do Prisma 7 não expressa (CHECK). Cada caso fica listado neste plano e comentado no `.prisma` com `///`.
3. **O schema é a fonte da verdade.** Modelos em PascalCase singular e campos em camelCase, mapeados para as tabelas e colunas atuais com `@@map` e `@map`. Os nomes no banco não mudam só por estética.
4. **Regras de negócio continuam nos services.** O repositório monta as consultas do Prisma e não expõe o `PrismaClient` para fora dele.
5. **Etapas pequenas, com a aplicação funcionando ao fim de cada uma.** Drizzle e Prisma convivem até a etapa 6.

## Decisões: do Drizzle para o Prisma nativo

| Hoje (Drizzle / PostgreSQL)                                                                        | No Prisma 7                                                                                                                                                                                                                                                                                                                                                                                                          | SQL restante              |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Schemas por domínio em `schemas/*.schema.ts`                                                       | Schema em vários arquivos em `prisma/schema/` (`auth.prisma`, `organization.prisma`, `storage.prisma`, `user-images.prisma`, `taxes.prisma`, `superuser.prisma`, `customers.prisma`). O `relations.ts` deixa de existir: relações e campos inversos ficam nos modelos.                                                                                                                                               | —                         |
| `uuid().default(sql\`uuidv7()\`)` (único recurso exclusivo do PostgreSQL 18 em uso)                | `String @id @default(uuid(7)) @db.Uuid`: o Prisma Client gera o UUIDv7 na aplicação, e a coluna fica sem default no banco. Com isso o projeto deixa de exigir o PostgreSQL 18 (ver etapa 6, _squash_ da linha de base). Os DTOs continuam validando `z.uuidv7()`.                                                                                                                                                    | —                         |
| `timestamp(..., { withTimezone: true }).defaultNow()` e `$onUpdate`                                | `DateTime @default(now()) @db.Timestamptz(6)` e `@updatedAt`. As colunas sem fuso do Better Auth (`organization.created_at`, `user.created_at`...) ficam `@db.Timestamp(6)`, como estão no banco.                                                                                                                                                                                                                    | —                         |
| `pgEnum('image_status')`                                                                           | `enum ImageStatus { pending ready  @@map("image_status") }`                                                                                                                                                                                                                                                                                                                                                          | —                         |
| `user.role` texto com `CHECK in ('user','superuser')`                                              | `enum UserRole { user superuser }`, sem a CHECK. O `auth:generate` do Better Auth declara o campo como `String`: o enum é mantido à mão em `auth.prisma` e conferido com `pnpm auth:check` (a etapa 4 registra o resultado).                                                                                                                                                                                         | Migração de tipo          |
| `superuser_audit_log.action` texto com tipo TS                                                     | `enum SuperuserAuditAction` com `@map` por valor (`organizationCreate @map("organization.create")`...). O tipo `SuperuserAuditAction` passa a vir do Prisma Client, e o mapper converte para os valores atuais da API, que não mudam.                                                                                                                                                                                | Migração de tipo          |
| `member.role`, `invitation.status` e `tax_brands.channel`                                          | Continuam `String`. Os dois primeiros pertencem ao Better Auth (`member.role` guarda vários papéis separados por vírgula), e `channel` é texto livre cadastrado pelo usuário.                                                                                                                                                                                                                                        | —                         |
| `jsonb().$type<TaxRate[]>()` e `details` da auditoria                                              | `Json`, validado com Zod ao ler e ao gravar (`taxRatesSchema.parse`), num único ponto do repositório. Sem gerador de tipos de terceiros.                                                                                                                                                                                                                                                                             | —                         |
| FK composta `tax_brands(organization_id, provider_id)`                                             | `@relation(fields: [organizationId, providerId], references: [organizationId, id], onDelete: Restrict)` mais `@@unique([organizationId, id])` em `TaxProvider`.                                                                                                                                                                                                                                                      | —                         |
| Índice único parcial `customers (organization_id, cpf) where deleted_at is null`                   | `@@unique([organizationId, cpf], where: raw("deleted_at IS NULL"))`, com a preview feature `partialIndexes`. Testar primeiro a forma objeto (`where: { deletedAt: null }`) e usar `raw(...)` só se ela não aceitar `null`.                                                                                                                                                                                           | Só no schema              |
| CHECK de CPF, celular, CEP, número, UF, metadados `ready`, tamanho positivo e `jsonb_array_length` | O Prisma 7 não declara CHECK. Ficam na migração (SQL editado com `--create-only`), documentadas por `///` no modelo. Os DTOs Zod continuam como primeira barreira, e um teste de integração confere que cada CHECK existe.                                                                                                                                                                                           | **Sim, na migração**      |
| Colunas calculadas `images.key` e `user_images.key` (`GENERATED ALWAYS AS`)                        | **Removidas.** A chave passa a ser um campo calculado por extensão do Prisma Client (`$extends({ result: { image: { key: { needs: {...}, compute } } } })`), com a fórmula única em `src/shared/storage/image-keys.ts`. Nenhuma consulta filtra por `key`: a verificação "chave compartilhada" passa a usar `importedKey`.                                                                                           | Migração de remoção       |
| `ilike` com `contains()` que escapa curingas                                                       | `{ contains: termo, mode: 'insensitive' }`. Confirmar em teste de integração se o Prisma escapa `%`, `_` e `\`. Se não escapar, manter o escape do termo num helper em TypeScript.                                                                                                                                                                                                                                   | —                         |
| `unaccent(name) ilike unaccent(termo)` (clientes)                                                  | Coluna `search_name` mantida pela aplicação: nome sem acentos e em minúsculas, calculado numa função única (`normalizeSearch`, com `normalize('NFD')`) e gravado em toda criação e edição. A busca usa `contains` nessa coluna com o termo normalizado do mesmo jeito. A extensão `unaccent` sai. Opcional: índice GIN `pg_trgm` declarado no schema (`@@index([searchName(ops: raw("gin_trgm_ops"))], type: Gin)`). | Preenchimento na migração |
| `select({...})` com `innerJoin`/`leftJoin`                                                         | `select` aninhado pelas relações (`member: { select: { user: { select: restrictedUser } } }`). As projeções viram constantes `satisfies Prisma.UserSelect`, com tipos por `Prisma.UserGetPayload<{ select: typeof restrictedUser }>`.                                                                                                                                                                                | —                         |
| `count(member.id)` com `groupBy`                                                                   | `_count: { select: { members: true } }`                                                                                                                                                                                                                                                                                                                                                                              | —                         |
| Lista paginada mais total                                                                          | `prisma.$transaction([findMany({ skip, take }), count({ where })])`, com o mesmo `where` tipado (`Prisma.UserWhereInput`).                                                                                                                                                                                                                                                                                           | —                         |
| `selectDistinctOn` (último `superuser.grant` por usuário)                                          | `findMany({ distinct: ['targetUserId'], orderBy: [{ targetUserId: 'asc' }, { createdAt: 'desc' }] })`                                                                                                                                                                                                                                                                                                                | —                         |
| `.returning()` e `.returning(colunas)`                                                             | Retorno de `create`/`update`/`delete` com `select`.                                                                                                                                                                                                                                                                                                                                                                  | —                         |
| Escrita filtrada por empresa (`where id and organization_id`)                                      | `update`/`delete` com `where: { id, organizationId }` (filtro extra em `WhereUnique`). O `P2025` (registro inexistente) vira `undefined` num helper `orNotFound()`, para o service seguir respondendo 404.                                                                                                                                                                                                           | —                         |
| `onConflictDoUpdate ... setWhere logo is null` (seed)                                              | `upsert` pela chave composta `organizationId_name` sem alterar o existente, seguido de `updateMany({ where: { id, logo: null }, data: { logo } })`, na mesma transação.                                                                                                                                                                                                                                              | —                         |
| Erro `23505` traduzido para 409 (CPF de cliente)                                                   | `Prisma.PrismaClientKnownRequestError` com código `P2002`, conferindo `meta.target`, num helper `isUniqueViolation(error, campos)`.                                                                                                                                                                                                                                                                                  | —                         |
| `db.transaction(async (tx) => ...)`                                                                | `prisma.$transaction(async (tx) => ..., { isolationLevel, timeout, maxWait })`, sempre com `timeout` explícito (o padrão de 5 s aborta operações que chamam o S3 ou o Better Auth).                                                                                                                                                                                                                                  | —                         |
| `SELECT ... FOR UPDATE` e `pg_advisory_xact_lock`                                                  | Ver "Concorrência sem SQL", abaixo.                                                                                                                                                                                                                                                                                                                                                                                  | —                         |

### Concorrência sem SQL

O Prisma não tem bloqueio de linha nem lock consultivo. As invariantes ficam protegidas com os dois mecanismos que o próprio Prisma recomenda.

**1. Transação `Serializable` com nova tentativa** para regras que leem um conjunto e gravam com base nele. O PostgreSQL detecta _write skew_ entre transações serializáveis, e uma delas falha com `P2034`.

- Casos que passam a usar esse mecanismo:
  - último proprietário (`changeMemberRole`, `removeMember`);
  - último superusuário (`setRole`, `softDeleteUser`), substituindo o `pg_advisory_xact_lock`;
  - `restoreUser`;
  - `reorderBrands`;
  - seed de taxas.
- Helper único em `src/shared/database/serializable.ts`: `runSerializable(prisma, fn, { retries: 3 })`, que repete a transação inteira em `P2034` com espera aleatória curta.
- O callback não pode ter efeitos externos (e-mails, S3). Eles continuam depois do commit, como hoje.
- **Limitação, igual à de hoje:** as rotas nativas do Better Auth (alterar cargo e remover membro pela própria empresa) não participam dessa proteção. Hoje elas também não usam os bloqueios.

**2. Bloqueio por escrita com versão** quando a transação depende de algo gravado fora dela.

- Caso: `withImage`. Ele chama o `updateProfile` do Better Auth, que grava `user.image` em outra conexão. Por isso o `Serializable` não basta.
- Nova coluna `version Int @default(0)` em `user_images` e `images`. A transação começa com `update({ where: { id, userId }, data: { version: { increment: 1 } } })`.
- O `UPDATE` do PostgreSQL bloqueia a linha até o commit, com o mesmo efeito do `FOR UPDATE`, mas pela API do Prisma.
- O `deleteUnreferenced` faz o mesmo antes de procurar referências. Assim, anexar e apagar a mesma foto continuam mutuamente exclusivos.
- O helper `lockRow` deixa a intenção explícita no código.

## Etapas

### Etapa 0 — Pré-requisitos

- [x] Plano 11 (clientes) concluído e no `develop`. O repositório de clientes entra nesta migração.
- [x] Etapa B do plano 04 pronta: `testcontainers` com PostgreSQL e o script `test:integration` (PostgreSQL 18 até o _squash_ da etapa 6, porque a linha de base ainda usa `uuidv7()`). Os testes de concorrência e de constraints desta migração dependem dela.
- [x] Inventário do banco de cada ambiente (desenvolvimento e produção, se existir): migrações do Drizzle aplicadas (`drizzle.__drizzle_migrations`) e versão do PostgreSQL. Todos os ambientes precisam estar na última migração (`0016_customers` ou posterior) antes da linha de base. **Feito** no banco de desenvolvimento, recriado com `prisma migrate reset` em 12/12/2026. Nenhum outro ambiente foi conferido.

### Etapa 1 — Infraestrutura do Prisma, convivendo com o Drizzle

- [x] Dependências:
  - `pnpm --filter backend-nestjs add @prisma/client@7 @prisma/adapter-pg@7 @better-auth/prisma-adapter`;
  - `pnpm --filter backend-nestjs add -D prisma@7 vitest-mock-extended`;
  - versionar o `pnpm-lock.yaml`;
  - conferir no `pnpm-workspace.yaml` se o pnpm pede `allowBuilds` para algum pacote do Prisma (engine de migração) e decidir lá.
- [x] `prisma.config.ts`:
  - schema em `prisma/schema/`;
  - migrações em `prisma/migrations/`;
  - `datasource.url` lida de `DATABASE_URL` com `env()` do `prisma/config`;
  - `dotenv` só nesse arquivo, como hoje no `drizzle.config.ts`.
- [x] `prisma/schema/main.prisma` com o gerador:

  ```prisma
  generator client {
    provider           = "prisma-client"
    output             = "../../src/generated/prisma"
    moduleFormat       = "esm"
    importFileExtension = "js"
    previewFeatures    = ["partialIndexes"]
  }

  datasource db {
    provider = "postgresql"
  }
  ```

- [x] `src/generated/` no `.gitignore` e fora do oxlint. `prisma generate` no `postinstall` do backend e antes de `build`, `lint` e `test`, para que CI e worktrees novos funcionem sem passo manual.
- [x] Scripts:
  - `db:generate`: `prisma migrate dev --create-only`;
  - `db:migrate`: `prisma migrate deploy`;
  - `db:migrate:dev`: `prisma migrate dev`;
  - `db:studio`: `prisma studio`;
  - `prisma:generate`.
  - Os scripts do Drizzle saem só na etapa 6.
- [x] `.env.example`: incluir `SHADOW_DATABASE_URL` se o `migrate dev` precisar de banco sombra no ambiente local. Sem credenciais reais.

### Etapa 2 — Schema equivalente e linha de base sem mudar o banco

- [x] Gerar um rascunho com `prisma db pull` num banco atualizado e reescrever à mão nos arquivos por domínio:
  - nomes de modelos, `@@map`/`@map`;
  - relações com nome e campos inversos;
  - `@db.Uuid`, `@db.Timestamptz(6)` e `@db.SmallInt`;
  - índices com os nomes atuais (`map:`);
  - `onDelete` iguais aos de hoje;
  - comentários `///` herdados dos schemas do Drizzle (autoria sem FK, exclusão lógica, auditoria).
- [x] Autoria: `createdBy`/`updatedBy` como `String? @map("created_by")` em cada modelo. Sem relação, de propósito, como hoje. O helper `authorship()` deixa de existir, e o comentário explicando a ausência da FK vai para cada modelo.
- [x] Better Auth:
  - `auth:generate` com `--adapter prisma`, gerando para `auth.generated.prisma`, fora do schema e ignorado pelo Git;
  - distribuir em `auth.prisma` e `organization.prisma`;
  - `auth.cli.ts` cria um `PrismaClient` com `PrismaPg`, sem conectar.
- [x] Linha de base `prisma/migrations/0_init/migration.sql`:
  - `prisma migrate diff --from-empty --to-schema prisma/schema --script`;
  - acrescentar à mão o que o schema não expressa: as CHECK atuais, as colunas calculadas (só nesta linha de base, pois saem na etapa 5) e a extensão `unaccent`, enquanto existir.
- [x] Verificar a equivalência: aplicar `0_init` num PostgreSQL vazio do testcontainers e as migrações do Drizzle em outro, e comparar os dois com `pg_dump --schema-only` (só no teste, não na aplicação). A diferença tem de ser vazia, exceto a tabela de controle de cada ferramenta.
- [x] Bancos existentes: `prisma migrate resolve --applied 0_init`, executado pelo usuário em cada ambiente e documentado no README. **Dispensado** no banco de desenvolvimento, recriado do zero; o comando segue no README para outros bancos.

### Etapa 3 — `PrismaService` e repositórios, módulo a módulo

- [x] `src/shared/database/prisma.service.ts`:
  - fábrica que cria o `PrismaClient` com `new PrismaPg({ connectionString })` lida do `ConfigService` (nunca de `process.env`), aplica as extensões (`key` das imagens) e exporta o tipo `PrismaDb`;
  - `$disconnect` no `onApplicationShutdown`;
  - `log: ['warn', 'error']` sem eventos `query`: parâmetros podem conter dados pessoais (LGPD);
  - `errorFormat: 'minimal'`.
- [x] Helpers em `src/shared/database/`:
  - `runSerializable`, `lockRow`, `orNotFound` (P2025) e `isUniqueViolation` (P2002);
  - o tipo `PrismaTransaction` exportado uma vez, no lugar do `Parameters<Parameters<...>>` atual.
- [x] Migrar, nesta ordem, com testes unitários a cada passo:
  1. `organization.repository.ts`: `member.findMany` com `select` de `organization` e `findUnique` por `organizationId_userId`, caso a chave composta exista (senão, `findFirst`).
  2. `images.repository.ts` e `user-images.repository.ts`:
     - `key` pela extensão;
     - `withImage`/`deleteUnreferenced` com `lockRow`;
     - referências em `user.image` com `equals`/`endsWith`/`contains`.
  3. `card-fees.repository.ts`:
     - `findAll` com `include` do provedor e `orderBy` por relação;
     - `saveProvider`/`saveBrand` com `create`/`update` e `organizationId` no `where`;
     - `reorderBrands` com `runSerializable`;
     - `findUserNames` com `findMany({ where: { id: { in } } })`.
  4. `customers.repository.ts`:
     - criação e edição com escrita aninhada do endereço (`address: { upsert }` / `{ delete: true }`);
     - busca em `searchName`;
     - exclusão lógica com `updateMany` filtrado por empresa;
     - P2002 → `CUSTOMER_CPF_TAKEN`.
  5. `superuser.repository.ts`:
     - `_count`, paginação com `$transaction([...])` e `distinct`;
     - todas as operações de papel, membro e exclusão lógica com `runSerializable`;
     - auditoria gravada pelo `tx` da mesma transação.
  6. Seeds (`initial-seed.service.ts`, `card-fees.seed.ts`), `seed.ts` e `superuser-cli.ts`. A CLI continua mostrando só mensagens previstas; erros do Prisma não chegam ao terminal.
- [x] Testes unitários dos repositórios:
  - trocar a simulação do `pg` (que confere o texto do SQL) por `mockDeep<PrismaDb>()` do `vitest-mock-extended`;
  - verificar os argumentos: `organizationId` em todo `where`, `select` sem campos sensíveis, `isolationLevel: 'Serializable'` nas operações críticas.

### Etapa 4 — Better Auth com o adaptador Prisma

- [x] `auth.factory.ts`: `prismaAdapter(prisma, { provider: 'postgresql', transaction: true })` (confirmar o nome da opção de transação na versão instalada). Avaliar `advanced.database.joins: true`, que exige as relações no schema.
- [x] Rodar `pnpm auth:check`. Os hooks de autoria (`adapter.update`), o `runAsActor`, `input: false`/`returned: false` e o bloqueio `ACCOUNT_DELETED` não mudam e precisam continuar passando nos testes atuais.
- [x] Testes e2e de autenticação, convites e área do superusuário passando sem mudança no `openapi.json`.

### Etapa 5 — Ajustes do schema para o modelo nativo (migração `1_prisma_native`)

Criar com `prisma migrate dev --create-only`, revisar o SQL e só então aplicar. Nada aqui apaga dados de negócio, mas há mudanças de tipo: **aplicar em produção só com autorização explícita**.

- [x] `user.role` → `UserRole`: SQL ajustado para `ALTER COLUMN ... TYPE "UserRole" USING role::"UserRole"`, não `DROP`/`ADD`. Remover `user_role_check`.
- [x] `superuser_audit_log.action` → `SuperuserAuditAction`, também com `USING` e convertendo cada valor atual (`organization.create`...) para o rótulo do enum no banco, que é o valor do `@map`.
- [x] IDs: `ALTER COLUMN id DROP DEFAULT` em todas as tabelas com `uuidv7()` (`images`, `user_images`, `tax_providers`, `tax_brands`, `superuser_audit_log`, `customers`, `customer_addresses`). Depois desta migração, nenhum objeto do banco usa `uuidv7()`.
- [x] Remover as colunas calculadas `images.key` e `user_images.key`, e com elas o índice único de `images.key` (a unicidade já vem do `id`). Acrescentar `version` nas duas tabelas.
- [x] Clientes:
  - acrescentar `search_name` e preencher na migração com `lower(unaccent(name))`;
  - em seguida, `NOT NULL` e `drop extension unaccent`;
  - teste de integração comparando o preenchimento do SQL com o `normalizeSearch` em nomes com acentos e cedilha.
- [x] Testes de integração (testcontainers):
  - cada CHECK recusa um valor inválido;
  - o índice parcial aceita CPF repetido após exclusão lógica;
  - a FK composta recusa bandeira com provedor de outra empresa;
  - **concorrência:** duas remoções simultâneas dos dois últimos proprietários (uma falha), duas revogações dos dois últimos superusuários (uma falha), e anexar com `deleteUnreferenced` em paralelo (a foto anexada nunca é apagada);
  - `contains` com `%` e `_` encontrando só o texto literal.

### Etapa 6 — Remoção do Drizzle

- [x] Remover `drizzle-orm`, `drizzle-kit` e `@better-auth/drizzle-adapter`, além de `drizzle.config.ts`, `src/shared/database/schemas/`, `DatabaseService` e os scripts antigos.
- [x] Remover a pasta `drizzle/`. O histórico fica no Git, e a linha de base `0_init` passa a ser o ponto de partida.
- [x] Remover `drizzle.__drizzle_migrations` de cada banco. É uma ação destrutiva: **só com autorização explícita**, executada pelo usuário e documentada no README. **Feito** em 12/12/2026 no banco de desenvolvimento, com autorização do usuário (schema `drizzle` inteiro).
- [x] _Squash_ da linha de base, para dispensar o PostgreSQL 18. Depois de `1_prisma_native` aplicada em todos os ambientes: **Feito** depois da conclusão: a nova `0_init` foi conferida contra as três migrações antigas, comparando o catálogo de dois bancos descartáveis (iguais) e com `migrate diff` (sem diferenças). O `migrate resolve` de cada banco existente está no README.
  - gerar a nova `0_init` com `prisma migrate diff --from-empty --to-schema prisma/schema --script`, mais as CHECK;
  - remover as migrações antigas;
  - rodar `prisma migrate resolve --applied 0_init` em cada ambiente (ação do usuário, documentada no README).
  - A nova linha de base não tem `uuidv7()`, colunas calculadas nem `unaccent`.
- [x] Testes de integração na imagem de PostgreSQL mais antiga que o projeto aceitar (a mínima da matriz de bancos do Prisma 7, definida nesta etapa) e no 18. Fixar essa versão como requisito. **Feito:** o Prisma 7 aceita do 9.6 ao 18, mas o requisito ficou no 15, a versão mais antiga ainda com correções de segurança (o 14 saiu de suporte em 12/11/2026). `TEST_POSTGRES_IMAGE` escolhe a imagem; os 20 testes passam no 15 e no 18.
- [x] `grep -rnE '\$queryRaw|\$executeRaw|Prisma\.sql|queryRawUnsafe|drizzle' src test` sem resultados. O `grep -rn 'uuidv7()' prisma` ainda encontra a linha de base `0_init` e a remoção dos defaults em `1_prisma_native`; zera no _squash_.

### Etapa 7 — Documentação

- [x] `backend-nestjs/AGENTS.md`:
  - reescrever a seção "Banco de dados" para o Prisma: schema em vários arquivos, `@map`, o fluxo `--create-only` → revisão → `migrate dev`, CHECK só na migração e comentadas no modelo, proibição de SQL cru em `src/`, `runSerializable`/`lockRow` e `timeout` explícito nas transações;
  - atualizar "Imagens": o ID (UUIDv7) é gerado pelo Prisma Client, e a chave vem da extensão `result`, não mais de coluna calculada. A regra "não gere o UUID na aplicação" deixa de valer; o registro `pending` continua inserido numa única instrução antes de assinar a URL;
  - atualizar o fluxo do Better Auth com `--adapter prisma`.
- [x] `AGENTS.md` da raiz: trocar "Drizzle, PostgreSQL 18+" por "Prisma, PostgreSQL <versão mínima>" no mapa do repositório.
- [x] `backend-nestjs/README.md`: requisito do PostgreSQL (sem "UUIDv7 nativo"), comandos do banco, linha de base e _squash_ (`migrate resolve`), referências do Prisma e do adaptador Better Auth. O `docker-compose.yml` pode continuar com `postgres:18-alpine`, que passa a ser só a versão recomendada.
- [x] Plano 04: trocar as menções a `uuidv7()`, colunas calculadas e `drizzle/` pelo estado novo, se ele ainda não tiver sido concluído.
- [ ] Plano 03 (CI): `prisma generate` (pelo `postinstall`) e `prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema --exit-code` para detectar schema sem migração. **Registrado no plano 03**, que ainda não foi implementado.
- [x] Mover este plano para `temp-docs/history/` com `git mv`, com data e resultado no topo.

## Desvios da implementação

- **Chave das imagens por função, sem extensão `$extends`.** `companyImageKey`/`userImageKey` em `src/shared/storage/image-keys.ts`, aplicadas pelos repositórios (`StoredImage`, `StoredUserImage`). O `PrismaService` continua uma subclasse simples do `PrismaClient`, que o Better Auth e os testes usam sem tipos derivados de extensão.
- **Sem coluna `version`.** O bloqueio por escrita usa um `update` sem alteração (`data: { userId }`), que bloqueia a linha do mesmo jeito sem coluna nova. Só `user_images` precisa dele; `images` não tem fluxo concorrente com o Better Auth. Não há helper `lockRow` genérico: o `lockImage` do repositório de fotos é o único caso.
- **`runSerializable` em `src/shared/database/transactions.ts`**, junto com `PrismaTransaction` e `TRANSACTION_TIMEOUT_MS` (15 s). O conflito chega como `P2034` numa consulta ou como `DriverAdapterError` (`TransactionWriteConflict`) no `COMMIT`; `isWriteConflict` reconhece os dois.
- **`nullIfNotFound` no lugar de `orNotFound`**, devolvendo `null`. Os services foram ajustados.
- **`isUniqueViolation(error, modelo)`**: com o driver adapter, o `P2002` não traz `meta.target`, só `meta.modelName`. O CPF é o único índice único de `Customer`, então o modelo basta.
- **Nomes de FKs e índices** passaram ao padrão do Prisma em `1_prisma_native`, com `ON UPDATE CASCADE` nas FKs (exceto a composta), para o `migrate diff` ficar vazio. A FK simples `tax_brands.provider_id` saiu: a composta já garante a referência.
- **`1_prisma_native` em `BEGIN`/`COMMIT`**: o Prisma não envolve migrações em transação, e uma falha no meio deixaria o banco pela metade.
- **Índice parcial na forma objeto** (`where: { deletedAt: null }`), sem `raw(...)`.
- **`contains` não escapa `%` e `_`** (confirmado): `escapeLike` e `normalizeSearch` em `src/shared/database/search.ts`.
- **Mocks sem `vitest-mock-extended`.** `createPrismaMock()` (`test/unit/prisma-mock.ts`) cria `vi.fn` sob demanda com um `Proxy` e executa `$transaction` com o próprio mock; `prismaError()` (`test/prisma-error.ts`) cria erros conhecidos.
- **Sem `SHADOW_DATABASE_URL` nem `db:migrate:dev`.** O `migrate dev --create-only` cria e apaga o banco sombra sozinho quando o usuário do banco pode criar bancos; aplicar é sempre `db:migrate` (`migrate deploy`), para conferir o destino antes. `prisma generate` roda só no `postinstall` (e em `pnpm prisma:generate`).
- **`log` padrão do Prisma**, sem eventos `query`; não há `log: ['warn', 'error']` explícito.
- **Etapa B do plano 04, parte do PostgreSQL**, implementada aqui: `vitest.config.integration.ts`, `test/integration/` (restrições, concorrência, busca e seeds) e o script `test:integration`. Os testes de concorrência falham se o `Serializable` ou o bloqueio da foto forem retirados (verificado trocando-os temporariamente).
- **Limitação aceita, como antes:** as rotas nativas do Better Auth para membros e a criação avulsa de bandeiras não usam `Serializable`.

## Decisões tomadas

- **UUIDv7 gerado pelo Prisma (`@default(uuid(7))`)**, sem default no banco. Dispensa o PostgreSQL 18, cujo único recurso exclusivo em uso é `uuidv7()`. As colunas calculadas existem desde o PostgreSQL 12 e saem nesta migração.
  - Custo: inserções feitas fora do Prisma Client (SQL manual, ferramentas externas) precisam informar o `id`.
  - As tabelas do Better Auth não são afetadas: os IDs delas são texto gerado pelo próprio Better Auth.
- **Enums do Prisma** para `user.role` (`UserRole`), `superuser_audit_log.action` (`SuperuserAuditAction`) e `images.status`/`user_images.status` (`ImageStatus`, que já é enum no banco).

## Riscos

| Risco                                                                                                  | Mitigação                                                                                                                        |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Regressão silenciosa nas invariantes de concorrência (último proprietário, último superusuário, fotos) | Testes de integração concorrentes na etapa 5, obrigatórios antes da etapa 6. `runSerializable` em um único lugar, com testes.    |
| Linha de base diferente do banco real (CHECK, índices, `onDelete`)                                     | Comparação por `pg_dump --schema-only` entre as duas migrações no testcontainers (etapa 2).                                      |
| CHECK fora do schema esquecidas em mudanças futuras                                                    | `///` no modelo, teste de integração por CHECK e regra no `AGENTS.md`. Reavaliar com o `@@check` do Prisma 8.                    |
| Instalação acidental do Prisma 8 RC (`latest` no npm)                                                  | Versões fixadas em `@7` e conferidas no lockfile.                                                                                |
| Tempo limite padrão de 5 s das transações interativas                                                  | `timeout` explícito em toda `$transaction` e regra no `AGENTS.md`.                                                               |
| Repetição por `P2034` executando efeitos duas vezes                                                    | Callbacks de `runSerializable` sem efeitos externos; e-mails e limpeza de sessões continuam depois do commit.                    |
| `contains` do Prisma não escapar curingas                                                              | Teste de integração. Se não escapar, manter o escape em TypeScript.                                                              |
| Better Auth gravando por caminhos não cobertos (hooks, `internalAdapter`)                              | Etapa 4 isolada, com `auth:check` e os testes e2e atuais sem mudança.                                                            |
| Inserção sem `id` fora do Prisma Client (SQL manual, ferramenta externa) depois de remover o default   | `id` obrigatório no banco: a inserção falha em vez de gravar um ID errado. Regra no `AGENTS.md`: escritas só pelo Prisma Client. |
| Logs do Prisma expondo dados pessoais                                                                  | Sem eventos `query`, `errorFormat: 'minimal'` e a CLI só com mensagens previstas.                                                |

## Evoluções (fora do escopo)

- Prisma 8 GA com suporte no Better Auth: levar as CHECK para `@@check` e eliminar o SQL manual das migrações.
- Índice GIN `pg_trgm` em `customers.search_name`, se a busca ficar lenta.

## Critério de conclusão

- `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm test:integration` e `pnpm build` passando no backend. `pnpm openapi:export` sem diferença no `openapi.json`.
- Nenhuma referência ao Drizzle em `backend-nestjs/` e nenhum SQL cru em `src/` (o `grep` da etapa 6 sem resultados). SQL só nas migrações, e apenas nos casos listados.
- `prisma migrate diff --from-migrations ... --to-schema ... --exit-code` sem diferenças.
- Os testes de concorrência da etapa 5 passam, e falham se `runSerializable` ou `lockRow` forem removidos da operação correspondente.
