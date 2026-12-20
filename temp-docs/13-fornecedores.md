# 13 — Cadastro de fornecedores

**Prioridade:** média · **Esforço:** médio (2 a 3 dias) · **Depende de:** plano 12 (Prisma) e plano 11 (clientes), já no `develop`

## Objetivo

Criar o cadastro de fornecedores da empresa ativa. O frontend ganha a seção **Fornecedores**, com busca, cadastro, edição e exclusão, no mesmo padrão da seção Clientes (tabela com busca na URL e modal de cadastro e edição).

O modelo partiu das NF-e de compra de peças (modelo 55) da empresa: o fornecedor é o emitente da nota (`<emit>`). Os campos guardados são os que identificam e localizam o fornecedor; dados que mudam a cada nota ficam de fora.

## Entidade `suppliers`

| Coluna               | Tipo      | Obrigatório | Regra                                                                                                   | Origem na NF-e                   | Exibição                                                  |
| -------------------- | --------- | ----------- | ------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------- |
| `id`                 | `uuid` v7 | Sim         | `@default(uuid(7))`                                                                                     | —                                | —                                                         |
| `organization_id`    | `text`    | Sim         | FK para a empresa, `on delete cascade`                                                                  | —                                | —                                                         |
| `nickname`           | `text`    | Sim         | **Apelido** definido no cadastro e editável depois. Até 60 caracteres. Único entre os ativos da empresa | — (o formulário sugere `xFant`)  | Como gravado                                              |
| `legal_name`         | `text`    | Sim         | Razão social, até 200 caracteres                                                                        | `xNome`                          | Como gravado                                              |
| `trade_name`         | `text`    | Não         | Nome fantasia, até 200 caracteres; nulo quando igual à razão social                                     | `xFant`                          | Como gravado                                              |
| `cnpj`               | `text`    | Sim         | 14 caracteres, alfanumérico (ver abaixo), maiúsculas, com dígitos verificadores válidos. Único entre os ativos da empresa (cada filial tem o seu) | `CNPJ`                           | `00.000.000/0000-00` ou `AB.CDE.FGH/0001-00`              |
| `state_registration` | `text`    | Não         | Inscrição estadual: até 14 dígitos ou `ISENTO`. Necessária para NF-e de devolução                       | `IE`                             | Como gravado                                              |
| `phone`              | `text`    | Não         | Fixo ou celular com DDD: 10 ou 11 dígitos                                                               | `fone`                           | `(51) 2121-6600`                                          |
| `email`              | `text`    | Não         | Minúsculas; contato para pedidos                                                                        | —                                | Como gravado                                              |
| `address`            | `text`    | Sim         | Logradouro, número, complemento e bairro numa linha, até 300 caracteres                                 | `xLgr`, `nro`, `xCpl`, `xBairro` | `R Sergio Jungblut Dieterich, 604, Barracão 11 - Sarandi` |
| `city`               | `text`    | Sim         | Até 120 caracteres                                                                                      | `xMun`                           | Como gravado                                              |
| `zip_code`           | `text`    | Sim         | 8 dígitos                                                                                               | `CEP`                            | `00000-000`                                               |
| `state`              | `text`    | Sim         | UF da lista das 27                                                                                      | `UF`                             | Como gravado                                              |
| Datas e autoria      | —         | Sim         | `created_at`, `updated_at`, `created_by` e `updated_by`, sem FK                                         | —                                | `EntityTimestamps`                                        |
| `deleted_at`/`_by`   | —         | Não         | Exclusão lógica, como nos clientes                                                                      | —                                | —                                                         |

- **CNPJ alfanumérico** (ajuste de 20/12/2026): desde julho de 2026 a Receita Federal emite CNPJ com letras nas 12 primeiras posições (IN RFB 2.229/2024).
  - Os dois dígitos verificadores continuam numéricos, calculados pelo valor ASCII menos 48 de cada caractere, o que mantém o resultado dos CNPJs só com números.
  - O validador fica em `src/shared/validation/cnpj.ts`, compartilhado com o plano 13a (clientes pessoa jurídica). Quem for implementado primeiro o cria.
- Únicos parciais (`where: { deletedAt: null }`): `(organization_id, cnpj)` e `(organization_id, nickname)`. O apelido é comparado como gravado; o DTO normaliza espaços.
- `check` na migração: `cnpj ~ '^[A-Z0-9]{12}\d{2}$'`, `phone ~ '^\d{10,11}$'`, `zip_code ~ '^\d{8}$'`, `state ~ '^[A-Z]{2}$'` e `state_registration ~ '^(\d{2,14}|ISENTO)$'`.
- Fora do modelo, de propósito:
  - `CRT` (regime tributário), `CNAE` e `IM`: o CNAE e a IM só aparecem em parte das notas, e o regime vale por nota, não pelo cadastro.
  - País: fornecedor com CNPJ é brasileiro.
  - Código IBGE do município: não é usado por nenhum fluxo atual.
  - CPF: nenhuma nota usa emitente pessoa física; o cadastro aceita só CNPJ.

## Busca

Um campo de busca procura em **apelido, razão social, nome fantasia, CNPJ, cidade, endereço, telefone e e-mail**.

- O termo é dividido em palavras (até 5; o restante é ignorado).
- **AND dentro da coluna, OR entre colunas:** o fornecedor aparece quando alguma coluna contém **todas** as palavras.
  - "auto pratense" encontra a razão social "AUTO PRATENSE LTDA".
  - "motors sarandi" não encontra a "DISTRIBUIDORA ... MOTORS IMPORTS" do Sarandi: "motors" está na razão social e "sarandi" no endereço, e cada coluna precisa conter as duas.
- Texto: `contains` com `mode: 'insensitive'` e cada palavra escapada por `escapeLike` (`%` e `_` valem como texto).
- CNPJ: comparado com a palavra reduzida a letras maiúsculas e dígitos (sem pontos, barra e hífen), só quando ela tem ao menos um dígito ("91.612" procura "91612"; "ab.cde" sem dígitos é tratada só como texto).
- Telefone: comparado só com os dígitos da palavra, e só quando ela tem dígitos.
- Em Prisma, sem SQL cru: `OR` com um item por coluna, cada um com `AND` de um `contains` por palavra, junto do filtro da empresa e de `deletedAt: null`.
- Ordenação por apelido, com paginação de 20, como em clientes.
- **Limitação:** sem coluna normalizada nem `unaccent`, a busca ignora maiúsculas, mas não acentos: "pecas" não encontra "PEÇAS". As NF-e costumam vir sem acentos, mas o apelido e os nomes digitados à mão podem ter. Se isso incomodar, a saída é uma coluna normalizada por campo pesquisado ou a extensão `unaccent` com consulta crua, ambas fora deste plano.

## Permissões

Como em clientes: qualquer membro busca, cadastra e edita; só owner e admin excluem. A empresa vem sempre da sessão validada.

## Tarefas

### Backend

- [ ] `prisma/schema/suppliers.prisma` com o modelo `Supplier` (`@@map("suppliers")`), relação com `Organization` e os dois únicos parciais. Comentários `///` com as CHECK da migração.
- [ ] Migração `3_suppliers` com `db:generate`, acrescentando à mão as CHECK.
- [ ] Validação de CNPJ em `src/shared/validation/cnpj.ts`, se o plano 13a ainda não a tiver criado:
  - aceita o formato numérico e o alfanumérico;
  - dígitos verificadores pelo valor ASCII menos 48;
  - recusa sequências repetidas;
  - normaliza minúsculas;
  - testes com os exemplos oficiais da Receita e os mesmos casos no frontend;
  - **ao implementar, conferir na norma e na calculadora oficial da Receita se há letras vedadas.**
- [ ] Módulo `src/modules/suppliers/` (controller, service, repository, DTOs e mapper):
  - `GET /suppliers?search=&page=` (lista paginada), `GET /suppliers/:id`, `POST /suppliers`, `PATCH /suppliers/:id` e `DELETE /suppliers/:id` (exclusão lógica, 204, só owner/admin);
  - `409` com `code: 'SUPPLIER_CNPJ_TAKEN'` e o `supplierId` existente para CNPJ repetido, e `409 SUPPLIER_NICKNAME_TAKEN` para apelido repetido, ambos por `isUniqueViolation`, inclusive em corrida;
  - `Cache-Control: private, no-store`; `createdAt`/`updatedAt` em ISO e autores com nome, como em clientes.
- [ ] Filtro de busca numa função pura (`supplierSearchFilter`) com a regra AND/OR acima.
- [ ] Testes: DTO, filtro de busca (AND dentro da coluna, OR entre colunas, escape, CNPJ numérico e alfanumérico), repositório com `createPrismaMock`, e2e HTTP (permissões, isolamento entre empresas, 409) e integração (CHECK, únicos parciais liberados após exclusão lógica, busca contra o banco).
- [ ] `pnpm openapi:export` e `openapi.json` versionado.

### Frontend

- [ ] `features/suppliers/` (schemas com `apiContract`, services, hooks com React Query separados por usuário e empresa, formulário e modal).
- [ ] Rota `(private)/fornecedores` com `requireSession()`, `SectionCard`, `DataTable` e a busca na URL (`?busca=&pagina=&fornecedor=`), como em clientes.
- [ ] Item **Fornecedores** na sidebar.
- [ ] Formulário: apelido, razão social, nome fantasia, CNPJ (máscara alfanumérica, `AA.AAA.AAA/AAAA-00`), inscrição estadual (com opção **Isento**), telefone (máscara para fixo e celular), e-mail, endereço, cidade, CEP (máscara) e UF. Ao preencher o nome fantasia, sugere o apelido se ele ainda estiver vazio.
- [ ] Tabela: apelido, razão social, CNPJ, cidade/UF e telefone; ações Editar e Excluir (esta só para owner/admin).
- [ ] Aviso para `SUPPLIER_CNPJ_TAKEN` com a opção de abrir o fornecedor existente; erro no campo para `SUPPLIER_NICKNAME_TAKEN`.
- [ ] Testes de `test/suppliers.test.mjs` (schemas, máscaras, CNPJ numérico e alfanumérico e payload).

### Documentação

- [ ] READMEs do backend (rotas, regras e busca) e do frontend (seção Fornecedores).
- [ ] Mover este plano para `temp-docs/history/` ao concluir, com data e resultado no topo.

## Evoluções (fora do escopo)

- Importar o fornecedor pelo XML da NF-e: preenche tudo, exceto apelido e e-mail, e reconhece o fornecedor já cadastrado pelo CNPJ.
- Busca sem acentos (ver "Limitação" na busca).
- Vincular fornecedores às peças e às compras.

## Critério de conclusão

- `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm test:integration` e `pnpm build` passando nos dois projetos, com o `openapi.json` atualizado.
- Busca seguindo a regra AND dentro da coluna e OR entre colunas, com testes que mostram um caso que casa e um que não casa.
- CNPJ e apelido únicos por empresa entre os ativos, livres de novo após a exclusão lógica.
