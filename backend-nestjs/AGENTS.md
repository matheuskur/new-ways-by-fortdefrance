# Orientações para o backend

Complementa o [AGENTS.md da raiz](../AGENTS.md). Configuração, rotas e fluxos implementados estão no [README.md](README.md).

## Comandos e validação

- Valide com `pnpm build`, `pnpm lint`, `pnpm test` e `pnpm test:e2e`, conforme o escopo; mudanças de schema, migrações, restrições ou transações também com `pnpm test:integration` (exige Docker).
- Gere módulos, controllers e services com a CLI oficial do NestJS quando aplicável.
- Banco: após alterar `prisma/schema/`, rode `pnpm db:generate` (cria a migração sem aplicar), revise o SQL gerado e rode `pnpm prisma:generate`. Confira o banco de destino antes de `pnpm db:migrate`; não aplique migrações destrutivas sem autorização explícita.
- Better Auth: após mudar plugins ou opções, rode `pnpm auth:generate`, leve as mudanças de `auth.generated.prisma` para `prisma/schema/` (mantendo nomes em camelCase com `@map`), gere a migração e valide com `pnpm auth:check`.
- Seeds: ficam em `src/shared/database/seeds/` e são chamados em sequência por `src/seed.ts` (`pnpm db:seed`). Não os registre na API.
- Linha de comando: `src/superuser-cli.ts` (`pnpm superuser:grant|revoke <email>`) usa um módulo mínimo sem HTTP e mostra só mensagens previstas, nunca detalhes do banco.

## Arquitetura e código

- Mantenha `type: module` e resolução `NodeNext`: extensão `.js` em imports relativos e `import type` para tipos.
- Funcionalidades em `src/modules/<domínio>/`, com controller, service, repository e DTOs. Infraestrutura reutilizável em `src/shared/`.
- Repositories tratam persistência via `PrismaService`; regras de domínio ficam nos services.
- Schemas Zod com tipos derivados por `z.infer`. Use o Standard Schema nativo do NestJS em parâmetros, corpo e query, com `StandardSchemaValidationPipe` global.
- OpenAPI gerado pelo Swagger a partir dos schemas de validação. Mantenha Scalar em `/docs`, Swagger UI em `/swagger` e o documento em `/openapi.json`.
- Toda rota declara o schema da resposta de sucesso: `@ApiOkResponse`/`@ApiCreatedResponse` com `standardSchema`, ou `@HttpCode(204)` com `@ApiNoContentResponse`. Rotas fora do contrato com o frontend usam `@ApiExcludeEndpoint`/`@ApiExcludeController`. O schema declarado deve descrever o que a rota de fato devolve (de preferência, o mesmo usado no `parse` da resposta).
- `openapi.json` é o contrato consumido pelo frontend e, como exceção à regra de não versionar artefatos gerados, fica no Git. Ao mudar rotas ou DTOs, rode `pnpm openapi:export` e versione o arquivo; o `pnpm test:e2e` falha se ele estiver desatualizado ou se alguma rota não declarar a resposta.
- Respostas de entidades editáveis incluem `createdAt` e `updatedAt` em ISO 8601, convertidos no mapper a partir das colunas de auditoria.

## Ambiente

- Validação e tipagem do ambiente somente em `src/shared/config/env.ts`, aplicadas no `ConfigModule.forRoot`. Consuma por `ConfigService<Environment, true>` com `infer: true`; não leia `process.env` no restante da aplicação.
- Preserve os nomes existentes (`S3_REGION`, `S3_KEY_ID`, `S3_KEY_SECRET`, `FRONTEND_URL`, `SMTP_*`, `BETTER_AUTH_*`, `INITIAL_*`). Normalize opcionais vazias para `undefined`.
- `S3_KEY_ID` e `S3_KEY_SECRET` são informadas juntas; sem elas, use a cadeia padrão AWS.
- Atualize `.env.example` a cada variável nova ou alterada, sem credenciais reais.

## Banco de dados (Prisma)

- Schema por domínio em `prisma/schema/` (`auth`, `organization`, `storage`, `taxes`, `superuser`, `customers`). Novos modelos, enums e relações vão para o arquivo do domínio. Campos em camelCase com `@map` para colunas em snake_case; modelos com `@@map` para o nome da tabela.
- Configuração em `prisma.config.ts` (único lugar fora de `env.ts` que lê `process.env`, porque roda na CLI do Prisma); migrações em `prisma/migrations/`. O cliente gerado em `src/generated/prisma/` não é versionado.
- Use a API do Prisma Client. Não use `$queryRaw`, `$executeRaw` nem `Prisma.sql` no código: SQL escrito à mão só em migrações, para o que o schema não expressa (as CHECK constraints). Comente no schema toda restrição que exista só na migração e cubra-a em `test/integration/`.
- IDs: `@default(uuid(7)) @db.Uuid`, gerados pelo Prisma Client. Não crie default de ID no banco.
- Erros do banco: use os helpers de `src/shared/database/prisma-errors.ts` (`isUniqueViolation(error, 'Modelo')`, `isForeignKeyViolation`, `nullIfNotFound`) em vez de comparar códigos ou nomes de constraints.
- Busca por "contém": escape o termo com `escapeLike` (`src/shared/database/search.ts`), porque o `contains` do Prisma não escapa `%` e `_`.
- Regras que dependem de outras linhas (último proprietário, último superusuário, reordenação, seeds) usam `runSerializable` (`src/shared/database/transactions.ts`). Não faça efeitos externos (e-mail, S3) dentro da operação, que pode ser repetida; faça-os depois do commit.
- Modele as restrições pelo fluxo atual; não preserve campos ou nulabilidade apenas por compatibilidade com registros antigos.
- Autoria: entidades de negócio (`organization`, `member`, `tax_providers`, `tax_brands`; `images` só com `created_by`) têm `created_by` e `updated_by` com o id do usuário, declaradas em cada modelo como `createdBy`/`updatedBy`. Sem chave estrangeira, de propósito, para o registro sobreviver à exclusão da conta. O id vem sempre da sessão validada (`session.user.id`), passado como `actorId` obrigatório aos métodos de escrita do repositório; nunca aceite autoria nos DTOs. Ações de sistema (seed e linha de comando) deixam nulo; o autor delas fica na auditoria. As colunas não saem nas respostas da API.
- Autoria nas rotas do Better Auth: hooks em `auth.options.ts` (campos com `input: false` e `returned: false`). Em ações de sistema sem sessão, envolva a chamada em `runAsActor` (`src/shared/authorship/actor-context.ts`), porque os hooks recebem o proprietário ou o membro, não quem age. Alterar cargo e aceitar convite gravam a autoria no hook `after` global.

## Autenticação e multiempresa

- Better Auth com adaptador Prisma (`@better-auth/prisma-adapter`, com `transaction: true`) e plugin Organization. Preserve as rotas nativas em `/api/auth/*`; não duplique fluxos de senha, sessão, membros, papéis ou convites em controllers próprios.
- Crie a aplicação com `bodyParser: false` e configure HTTP com `setupHttp`: o handler Better Auth é registrado antes dos parsers JSON/urlencoded. Preserve CORS com credenciais e origem explícita, e as verificações de origem/CSRF do Better Auth.
- Origens aceitas: `FRONTEND_URL` mais `EXTRA_FRONTEND_ORIGINS`, unidas por `frontendOrigins()` em `env.ts` e usadas no CORS e nos `trustedOrigins`. Cada origem extra recebe cookies de sessão com credenciais e passa pela verificação de CSRF, portanto amplia a superfície de ataque. Em produção, deixe a variável vazia ou use apenas origens HTTPS exatas sob controle do projeto; nunca aceite curingas, padrões, `null` ou origens de terceiros. A variável existe para desenvolvimento local, como o build de produção do frontend em `http://localhost:3001`.
- `BETTER_AUTH_URL` e `BETTER_AUTH_SECRET` (mínimo 32 caracteres) são validados no ConfigModule. Não use o JWT legado para validar sessões.
- Não há guard global: proteja controllers privados com `AuthGuard` e obtenha a sessão pelo decorator `Session`. Reutilize os tipos inferidos do Better Auth.
- Superusuário: papel em `user.role`, decidido somente por `isSuperuser` (`src/modules/superuser/superuser-access.ts`: papel `superuser` e e-mail confirmado). Rotas da área usam `SuperuserGuard`. Conceder ou revogar passa sempre pelo `SuperuserRolesService` (tela, `src/superuser-cli.ts` e seed), que mantém ao menos um superusuário, grava a auditoria e avisa todos os superusuários. Não altere `user.role` por outro caminho nem dê `input: true` ao campo.
- Exclusão lógica de contas: só pelo `SuperuserUsersService` (`softDelete`/`restore`), que usa transação `Serializable` como as alterações de papel e apaga as sessões depois do commit. Nunca apague linhas de `user`. Conta com `deleted_at` não vale como proprietária, superusuária nem destinatária de avisos: filtre por `deletedAt: null` em novas consultas desse tipo. O bloqueio de acesso fica no hook de criação de sessão do Better Auth (`ACCOUNT_DELETED`).
- Exceção à regra de não duplicar fluxos de membros: editar empresa, alterar cargo e remover membro pela área do superusuário são próprios (`SuperuserRepository`), porque o Better Auth só os oferece a membros. Reproduzem as regras do plugin (papéis `owner`/`admin`/`member`, código imutável, ao menos um `owner`) em transação `Serializable`, e chamam explicitamente os efeitos dos hooks (e-mails). Criar empresa e adicionar membro usam as ações de sistema `auth.api.createOrganization`/`addMember` sem headers; a rota nativa de criação fica fechada (`allowUserToCreateOrganization: false`).
- A área do superusuário expõe de usuários apenas `id`, `name`, `email`, `emailVerified`, data de cadastro, vínculos e papel; nunca sessões, IP, user agent, contas, tokens ou senha. Toda operação da área grava `superuser_audit_log` (na mesma transação quando a operação é própria).
- Operações por empresa: chame `OrganizationAccessService.requireActiveOrganization(session)` no service antes de acessar dados. O vínculo é consultado no banco a cada operação; não confie apenas em `activeOrganizationId` nem aceite a empresa no DTO.
- Repositories recebem o `organizationId` validado e o aplicam na criação e nos filtros de leitura, atualização e exclusão. Verifique papéis quando a operação exigir (por exemplo, owner/admin para editar).

## Imagens (S3 com URLs pré-assinadas)

- Upload e leitura vão direto ao S3 por URLs pré-assinadas. Nunca receba arquivos, multipart, buffers ou streams nas rotas.
- A solicitação de upload recebe apenas `key` (prefixo no S3); não exija filename, contentType, size ou checksum.
- O Prisma gera o ID (UUIDv7) no `create`, e a chave completa é derivada dele por `companyImageKey`/`userImageKey` (`src/shared/storage/image-keys.ts`); não grave a chave no banco nem gere o UUID por outro meio. Insira o registro `pending` antes de assinar a URL. Preserve pendências se a assinatura falhar.
- Fotos pessoais: anexar e excluir bloqueiam a linha da foto com um `update` sem alteração dentro da transação (o Better Auth grava o perfil por outra conexão, então `Serializable` não basta). Mantenha esse bloqueio em `withImage` e `deleteUnreferenced`.
- Assine PUT com `If-None-Match: *` quando `S3_USE_CONDITIONAL_UPLOAD=true`. Na confirmação, valide tipo e tamanho via `HeadObject`, persista os metadados e só então marque `ready` e libere leitura.
- Tipo e tamanho só podem ser nulos em `pending`; mantenha as CHECK constraints de metadados em `ready` e tamanho positivo.
- Fotos pessoais: módulo independente `src/modules/user-images/`, tabela `user_images`, chave `user-image/<userId>/<UUID>`, `key` aceita somente `user-image`. Exigem sessão, sem organização; todas as operações e a limpeza se limitam ao usuário da sessão.
- Imagens de empresa: módulo `images`, prefixos em `src/shared/storage/image-keys.ts` (nenhum habilitado até seus domínios existirem), chave com organização, prefixo e UUID; exigem vínculo atual com a organização ativa.
- Bucket privado, URLs com validade limitada. Não persista nem registre URLs assinadas.

## E-mail

- Use o `EmailModule` de `src/shared/email/` (Nodemailer via SMTP): importe o módulo e injete `EmailService`. Não crie rotas genéricas de envio nem outros clientes. E-mails de autenticação ficam no `AuthEmailsService`.
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` e `SMTP_FROM` são configurados juntos. TLS direto com `SMTP_SECURE=true`, STARTTLS obrigatório com `false`; não desabilite a validação de certificados. Encerre o transporte no desligamento.
- Nunca registre credenciais, destinatários, tokens, links, conteúdo ou respostas brutas do provedor.

## Testes

- Todos os testes ficam em `test/`, nunca em `src/`: unitários em `test/unit/<módulo>/`, HTTP/e2e em `test/e2e/`, integração com banco real em `test/integration/*.int-spec.ts`.
- Testes unitários e HTTP simulam banco, S3 e transporte SMTP. Nos unitários, simule o Prisma com `createPrismaMock()` (`test/unit/prisma-mock.ts`) e erros com `prismaError(código, modelo)` (`test/prisma-error.ts`).
- Testes de integração sobem um PostgreSQL 18 com Testcontainers (para a versão mínima, `TEST_POSTGRES_IMAGE=postgres:15-alpine`), aplicam as migrações e limpam as tabelas entre os testes (`test/integration/database.ts`). Cubra neles restrições que só existem nas migrações e regras de concorrência.
