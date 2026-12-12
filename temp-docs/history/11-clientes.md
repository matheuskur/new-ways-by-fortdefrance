# 11 — Cadastro de clientes

> **Concluído em 11/12/2026.** Backend em `26ecff64`, frontend em `84442141` e `9aacdad8`. Desvios no fim do arquivo.

**Prioridade:** alta · **Esforço:** grande (3 a 4 dias) · **Depende de:** planos 08, 09 e 10, já concluídos

## Objetivo

Criar o cadastro de clientes da empresa ativa. O frontend ganha a seção **Clientes**, onde o membro busca, cadastra, edita e exclui clientes. Para cadastrar há duas entradas: a aba **Novo** e um modal aberto da tela **Buscar**. As duas ficam por enquanto, e uma delas sai depois.

## Entidades

### `customers`

| Coluna            | Tipo            | Obrigatório | Regra                                                       | Exibição           |
| ----------------- | --------------- | ----------- | ----------------------------------------------------------- | ------------------ |
| `id`              | `uuid` v7       | Sim         | Chave primária                                              | —                  |
| `organization_id` | `text`          | Sim         | FK para a empresa, `on delete cascade`                      | —                  |
| `name`            | `text`          | Sim         | Maiúsculas com acentos (`pt-BR`), espaços normalizados      | Como gravado       |
| `cpf`             | `text`          | Sim         | 11 dígitos com dígitos verificadores válidos                | `000.000.000-00`   |
| `phone`           | `text`          | Sim         | Celular brasileiro: DDD válido + 9 + 8 dígitos              | `(51) 9 9617-4061` |
| `email`           | `text`          | Não         | Minúsculas, sem espaços. Pode repetir na empresa            | Como gravado       |
| `birth_date`      | `date`          | Não         | Entre 1900 e hoje, sem idade mínima                         | `dd/mm/aaaa`       |
| Datas e autoria   | `...authorship` | Sim         | `created_at`, `updated_at`, `created_by` e `updated_by`     | `EntityTimestamps` |
| `deleted_at/_by`  | —               | Não         | Exclusão lógica                                             | —                  |

- Único parcial em `(organization_id, cpf) where deleted_at is null`.
- `check`: `cpf ~ '^\d{11}$'` e `phone ~ '^\d{2}9\d{8}$'`.

### `customer_addresses`

Opcional, com no máximo um endereço por cliente.

| Coluna              | Tipo            | Obrigatório | Regra                                                      | Exibição           |
| ------------------- | --------------- | ----------- | ---------------------------------------------------------- | ------------------ |
| `id`                | `uuid` v7       | Sim         | Chave primária                                             | —                  |
| `customer_id`       | `uuid`          | Sim         | Único, FK para o cliente, `on delete cascade`              | —                  |
| `zip_code`          | `text`          | Sim         | 8 dígitos                                                  | `00000-000`        |
| `street`            | `text`          | Sim         | —                                                          | Como gravado       |
| `number`            | `text`          | Não         | Só dígitos. `null` quando o endereço não tem número        | Número ou `S/N`    |
| `complement`        | `text`          | Não         | —                                                          | Como gravado       |
| `district`          | `text`          | Sim         | Bairro                                                     | Como gravado       |
| `city`              | `text`          | Sim         | —                                                          | Como gravado       |
| `state`             | `text`          | Sim         | Uma das 27 UFs, de uma lista fixa                          | Sigla              |
| `ibge_code`         | `text`          | Não         | Reservado para o ViaCEP                                    | —                  |
| Datas e autoria     | `...authorship` | Sim         | Como em `customers`                                        | —                  |

- O endereço é tudo ou nada: se vier, todos os campos obrigatórios vêm juntos.
- O número é obrigatório, a menos que a caixa **Sem número** esteja marcada. A API recebe `number: null` nesse caso.
- `check`: `zip_code ~ '^\d{8}$'`, `number ~ '^\d+$'` e `state ~ '^[A-Z]{2}$'`.

## Decisões

- **Escopo por empresa:** toda consulta filtra pelo `organization_id` da empresa ativa.
- **Normalização no backend:** o DTO Zod normaliza e valida tudo, para que nenhum cliente da API grave fora do padrão. O frontend repete a validação para responder na hora, com o CPF validado no blur do campo.
- **CPF duplicado:** o índice único decide, inclusive em corrida. O backend traduz o erro `23505` para `409` com `code: 'CUSTOMER_CPF_TAKEN'` e o `id` do cliente existente, e a tela oferece abrir esse cliente.
- **Busca por "contém":**
  - O termo é procurado com `ilike '%termo%'` em nome e e-mail, e só com os dígitos em CPF e celular.
  - A busca ignora acentos e caixa: "joao" encontra "JOÃO". A comparação usa `unaccent(name) ilike unaccent('%termo%')`, com a extensão `unaccent` do PostgreSQL, e o mesmo vale para o e-mail.
  - `%`, `_` e `\` digitados pelo usuário são escapados, para valerem como texto literal.
  - O resultado vem paginado e ordenado por nome.
- **Permissões:** qualquer membro lista, cadastra e edita. Só `owner` e `admin` excluem (`requireManager`).
- **Exclusão lógica:** as futuras ordens de serviço vão referenciar o cliente. Um CPF excluído pode ser cadastrado de novo.
- **Dados pessoais (LGPD):** as respostas usam `Cache-Control: private, no-store`, e os dados não vão para logs nem para a auditoria.

## Backend

- [x] Schema `src/shared/database/schemas/customers.schema.ts` com as duas tabelas, relações em `relations.ts`, exportação em `index.ts` e migração `0016_customers`. A migração começa com `create extension if not exists unaccent`.
- [x] Validação de CPF em `src/shared/validation/cpf.ts`, com testes de dígitos verificadores e de sequências repetidas (`111.111.111-11`).
- [x] Módulo `src/modules/customers/`:
  - `dto/customers.dto.ts`: entrada com normalização, endereço opcional completo, query (`search`, `page`) e respostas com datas ISO e autoria.
  - `customers.repository.ts`:
    - lista paginada com total;
    - detalhe com `left join` no endereço;
    - criação e edição em transação, com upsert ou remoção do endereço;
    - exclusão lógica;
    - nomes dos autores, como em `card-fees`.
  - `customers.service.ts`: exige empresa ativa, aplica as permissões, grava a autoria e traduz o conflito de CPF.
  - `customers.controller.ts`:

    | Método e rota           | Ação                     | Quem             |
    | ----------------------- | ------------------------ | ---------------- |
    | `GET /customers`        | Busca (`search`, `page`) | Membro           |
    | `GET /customers/:id`    | Detalhe com endereço     | Membro           |
    | `POST /customers`       | Cria                     | Membro           |
    | `PATCH /customers/:id`  | Edita                    | Membro           |
    | `DELETE /customers/:id` | Exclusão lógica (204)    | `owner`, `admin` |

- [x] Testes:
  - unitários de DTO, repositório (empresa em toda consulta, busca com `unaccent` e termo escapado, transação com endereço) e serviço (conflito de CPF, permissões);
  - e2e com 401, 403, 404 e 409.
- [x] `pnpm openapi:export` e seção "Clientes" no README do backend.

## Frontend

- [x] Navegação:
  - item **Clientes** (ícone `Users`) na sidebar, depois de Início;
  - seção `/clientes` em `header-tabs-config.ts`, com as abas **Buscar** (`/clientes`) e **Novo** (`/clientes/novo`).
- [x] Rotas em `app/(private)/clientes/`:
  - `layout.tsx` com `requireActiveOrganization()`;
  - `page.tsx` e `novo/page.tsx`, com `PageHeader` e `SectionCard`.
- [x] `features/customers/`, pensado para o reúso pelas futuras ordens de serviço:
  - `schemas.ts`, `services/customers-api.ts` e `hooks/`, com cache por usuário e empresa e mutações que invalidam a busca;
  - `components/customer-form.tsx`: formulário único para criar e editar, com as seções Dados pessoais e Endereço (recolhível). O campo Número só aceita dígitos, e a caixa **Sem número** limpa e desabilita o campo;
  - `components/customer-dialog.tsx` (criar e editar), carregado com `next/dynamic`.
- [x] Máscaras e validação em `lib/masks.ts` e `lib/documents.ts`:
  - funções `maskCpf`, `formatCpf`, `isValidCpf`, `maskPhone`, `formatPhone`, `maskZipCode` e `formatZipCode`;
  - testes em `test/customers.test.mjs`, com os mesmos casos de CPF do backend.
- [x] Tela **Buscar**:
  - Campo de busca com um botão de lupa. A busca dispara pelo clique ou pelo Enter, sem debounce. O botão tem `aria-label` e o campo fica dentro de um `<form>`.
  - Termo e página ficam na URL (`?search=&page=`).
  - Botão **Novo cliente** que abre o modal.
  - Tabela (`components/data-table.tsx`) com Nome, CPF completo, Celular, E-mail, Cidade/UF e as ações Editar e Excluir.
  - Paginação e estado vazio com atalho para cadastrar.
- [x] Tela **Novo**: ao salvar, mostra um toast e volta para **Buscar** já filtrada pelo CPF do cliente criado.
- [x] Modal: cria ou edita.
  - Na edição, mostra `EntityTimestamps` com os autores e avisa sobre alterações não salvas.
  - Excluir pede confirmação em um `ConfirmDialog` destrutivo.
  - Em `CUSTOMER_CPF_TAKEN`, nas duas entradas, um `ConfirmDialog` oferece abrir o cliente existente.
- [x] README do frontend: rota `/clientes` e as duas formas de cadastro.

## Riscos

- **Validação duplicada:** o algoritmo de CPF existe no frontend e no backend. A mesma lista de casos nos dois testes evita divergência.
- **Busca por "contém" sem índice:** `ilike '%termo%'` percorre os clientes da empresa. Isso é aceitável no volume de uma oficina. Se ficar lento, entra um índice `pg_trgm` sobre uma função `immutable` que envolva o `unaccent`, porque o `unaccent` sozinho não pode ser indexado.
- **Extensão no banco de produção:** `create extension` exige permissão no banco. A imagem `postgres:18-alpine` do `docker-compose.yml` já traz o `unaccent`, e os PostgreSQL gerenciados costumam liberá-lo. Isso precisa ser conferido antes do deploy.
- **Nome em maiúsculas:** a grafia original se perde, por exemplo "McDonald". O requisito aceita isso.

## Fora do escopo

Já registrado em [features-futuras.md](features-futuras.md): ViaCEP, dados pelo CPF, vínculo com OS e veículos, importação e exportação, restauração de excluídos, e anonimização.

## Critério de conclusão

- O membro da empresa ativa busca, cadastra (pela aba e pelo modal), edita e exclui clientes, conforme as permissões.
- CPF, celular e CEP aparecem formatados na tela e ficam só com dígitos no banco.
- A busca encontra clientes por parte do nome, ignorando acentos.
- CPF inválido é recusado no blur e pelo backend. CPF repetido na empresa recebe `CUSTOMER_CPF_TAKEN`.
- Lint, typecheck, testes, e2e e build passam nos dois subprojetos, com `openapi.json` e READMEs atualizados.

## Desvios na implementação

- **`organization_id` é `text`**, e não `uuid`, porque `organization.id` do Better Auth é texto.
- **Parâmetros da URL em português**, como as rotas: `?busca=`, `?pagina=` (a partir de 1) e `?cliente=<id>`, que abre o modal. A URL muda pela History API, sem nova renderização no servidor.
- **Endereço "recolhível"** virou a caixa **Informar endereço** no cabeçalho da seção: desmarcada, os campos somem e a API recebe `address: null`. Assim o "tudo ou nada" fica explícito.
- **Erros com código:** além de `CUSTOMER_CPF_TAKEN` (com `customerId`), o 404 usa `CUSTOMER_NOT_FOUND`. A tradução do `23505` confere o nome do índice (`customers_organization_cpf_key`).
- **`requireManager` ganhou a mensagem como parâmetro**, para a recusa da exclusão falar de clientes, e não de taxas.
- **`QueryState`** saiu de `features/superuser` para `components/`, porque a busca de clientes também o usa.
- **Validação manual:** a extensão do Chrome não estava conectada, então as telas não foram testadas no navegador. O repositório foi exercitado contra o PostgreSQL local (busca sem acentos, por CPF, `%` literal, CPF repetido, remoção do endereço, exclusão lógica e recadastro do CPF), e os dados de teste foram apagados.
