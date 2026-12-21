# 13a — Clientes pessoa jurídica

**Prioridade:** alta · **Esforço:** médio (3 a 4 dias) · **Depende de:** plano 11 (clientes), já no `develop`. O plano 14 (ordens de serviço) depende deste.

## Objetivo

Permitir cadastrar clientes **pessoa jurídica** (empresas, frotas, locadoras) além das pessoas físicas, com os dados da empresa preenchidos pelo CNPJ através do **Minha Receita**. A OS (plano 14) e o PDF (plano 15) passam a mostrar CPF ou CNPJ conforme o tipo, como o projeto antigo fazia com `Customer.type` (`PERSON`/`COMPANY`) e `cpfCnpj`.

## Decisões

- **Uma tabela só:** `customers` ganha o tipo e um campo de documento, em vez de uma tabela nova. A OS referencia o cliente sem saber o tipo, e a busca, a exclusão lógica e o endereço continuam iguais.
- **`cpf` vira `document`** (CPF ou CNPJ), com `type` (`person` ou `company`). É uma mudança incompatível no contrato da API: a resposta e o DTO trocam `cpf` por `type` e `document`, e o código `CUSTOMER_CPF_TAKEN` vira `CUSTOMER_DOCUMENT_TAKEN`. O frontend muda no mesmo commit. Commit com `!` e rodapé `BREAKING CHANGE:`.
- **CNPJ alfanumérico:** desde julho de 2026 a Receita Federal emite CNPJ com letras nas 12 primeiras posições (IN RFB 2.229/2024). Os dois dígitos verificadores continuam numéricos e são calculados pelo valor ASCII menos 48 de cada caractere, o que mantém o resultado dos CNPJs só com números.
  - O validador aceita os dois formatos desde o início: `^[A-Z0-9]{12}\d{2}$`, em maiúsculas. **Ao implementar, conferir na norma e na calculadora oficial da Receita se há letras vedadas** e usar os exemplos oficiais nos testes.
  - O plano 13 (fornecedores) já foi ajustado para o mesmo formato. O validador fica em `src/shared/validation/cnpj.ts` e é criado pelo plano que for implementado primeiro.
- **Unicidade:** `(organization_id, document) where deleted_at is null`, como hoje com o CPF. CPF (11) e CNPJ (14) não colidem, pelo tamanho.

## Mudanças em `customers`

| Coluna               | Tipo   | Obrigatório | Regra                                                                                                     | Exibição                       |
| -------------------- | ------ | ----------- | --------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `type`               | enum   | Sim         | `person` ou `company`                                                                                     | "Pessoa física" / "Pessoa jurídica" |
| `document`           | `text` | Sim         | Substitui `cpf`. `person`: 11 dígitos com DV válidos. `company`: CNPJ de 14 caracteres (alfanumérico) com DV válidos | `000.000.000-00` ou `AB.CDE.FGH/0001-00` |
| `name`               | `text` | Sim         | Nome (pessoa física) ou **razão social** (pessoa jurídica), como hoje: maiúsculas, até 200 caracteres     | Como gravado                   |
| `trade_name`         | `text` | Não         | Nome fantasia, só em `company`, até 200 caracteres                                                        | Como gravado                   |
| `state_registration` | `text` | Não         | Inscrição estadual, só em `company`: até 14 dígitos ou `ISENTO` (mesma regra dos fornecedores)            | Como gravado                   |
| `phone`              | `text` | Sim         | `person`: celular, como hoje (DDD + 9 + 8 dígitos). `company`: fixo ou celular com DDD (10 ou 11 dígitos) | `(51) 2121-6600` / `(51) 9 9617-4061` |
| `birth_date`         | `date` | Não         | Só em `person`                                                                                            | `dd/mm/aaaa`                   |
| `search_name`        | `text` | Sim         | Passa a incluir o nome fantasia, normalizado junto com o nome                                              | —                              |

- **CHECK na migração** (substituem as do CPF):
  - `type = 'person'`: `document ~ '^\d{11}$'`, `phone ~ '^\d{2}9\d{8}$'`, `trade_name`, `state_registration` nulos;
  - `type = 'company'`: `document ~ '^[A-Z0-9]{12}\d{2}$'`, `phone ~ '^\d{10,11}$'`, `birth_date` nulo;
  - `state_registration ~ '^(\d{2,14}|ISENTO)$'`.
- **Migração dos dados:** `alter table ... rename column cpf to document`, `type` com padrão `person` para as linhas existentes (depois o padrão é removido), troca do único e das CHECK. A migração não apaga dados, mas muda o contrato: **confirmar com o usuário antes de aplicar** em bancos com dados reais.
- O endereço (`customer_addresses`) não muda.

## Busca

- O termo continua procurando no nome (agora também no nome fantasia, por `search_name`) e no e-mail.
- **Documento:** o termo é normalizado para letras maiúsculas e dígitos (sem pontos, barra e hífen) e procurado com `contains` em `document`, só quando tem ao menos 3 caracteres alfanuméricos. Isso cobre CPF, CNPJ numérico e CNPJ alfanumérico.
- **Telefone:** continua comparando só os dígitos.

## API

- `POST`/`PATCH /customers` recebem `type` e `document`, e os campos `tradeName` e `stateRegistration`. O DTO é uma união discriminada por `type` (Zod `discriminatedUnion`), para o OpenAPI e o frontend saberem quais campos valem em cada tipo.
- `PATCH` **não troca o tipo**. Trocar pessoa física por jurídica é um cadastro novo, porque o documento muda de natureza.
- As respostas trazem `type`, `document`, `tradeName` e `stateRegistration`.
- O 409 passa a `CUSTOMER_DOCUMENT_TAKEN`, com o `customerId` existente.

## Consulta do CNPJ — Minha Receita

O [Minha Receita](https://docs.minhareceita.org) publica os dados abertos de CNPJ da Receita Federal. É gratuito, não exige autenticação e tem código aberto, então pode ser hospedado por nós se for preciso.

### O que foi testado (20/12/2026)

Os testes foram feitos pelo MCP do Minha Receita (`https://mcp.minhareceita.org`, ferramenta `consultar_cnpj`), registrado no Claude Code deste projeto no escopo local, e pela API REST que ele usa por trás.

- **API REST:** `GET https://minhareceita.org/<cnpj>` (14 caracteres, sem pontuação), resposta JSON com `cache-control: max-age=432000` (5 dias). O MCP devolve o mesmo objeto. **O backend usa a API REST**, e não o MCP: o MCP é um protocolo para agentes e fica só como ferramenta de desenvolvimento.
- **Respostas:**
  - 200: dados da empresa;
  - 400 `{"message": "CNPJ 11.111.111/1111-11 inválido."}`;
  - 404: CNPJ não encontrado. O exemplo alfanumérico da Receita (`12.ABC.345/01DE-35`) deu 404, e não 400, ou seja, o formato alfanumérico é aceito.
- **Lote dos dados:** ferramenta `atualizacao`, `2026-12` no teste. Os dados são da base aberta da Receita, atualizada periodicamente: um CNPJ aberto há poucas semanas pode ainda não constar (404).
- **Dados incompletos são comuns.** No CNPJ 23.277.143/0001-40, a própria Fort de France, vieram vazios (`""`) o logradouro, o número, o complemento, os telefones e o e-mail. Vieram o bairro, o município, a UF, o CEP e o código IBGE.

### Campos usados

| Campo do Minha Receita                                 | Campo do cliente                     | Regra                                                                         |
| ------------------------------------------------------ | ------------------------------------ | ----------------------------------------------------------------------------- |
| `razao_social`                                         | `name`                               | Maiúsculas, como os outros nomes                                              |
| `nome_fantasia`                                        | `trade_name`                         | Nulo se vazio ou igual à razão social                                         |
| `ddd_telefone_1` (ou `ddd_telefone_2`)                 | `phone`                              | Só se tiver 10 ou 11 dígitos; senão, fica para o usuário                     |
| `email`                                                | `email`                              | Minúsculas; nulo se vazio                                                     |
| `cep`                                                  | `address.zipCode`                    | 8 dígitos                                                                     |
| `descricao_tipo_de_logradouro` + `logradouro`          | `address.street`                     | Tipo e logradouro juntos ("RUA" + "SERGIO JUNGBLUT DIETERICH"); se o logradouro já começar pelo tipo, só o logradouro. Vazio fica para o usuário |
| `numero`                                               | `address.number`                     | Só dígitos. `SN` ou `S/N` marcam **Sem número**; vazio ou com letras fica para o usuário |
| `complemento`, `bairro`, `municipio`, `uf`             | `complement`, `district`, `city`, `state` | Vazio vira nulo                                                          |
| `codigo_municipio_ibge`                                | `address.ibgeCode`                   | Preenche a coluna reservada no plano 11                                       |
| `descricao_situacao_cadastral`, `data_situacao_cadastral` | —                                 | Só exibidos: aviso quando a situação não é `ATIVA` (BAIXADA, INAPTA, SUSPENSA, NULA) |
| `natureza_juridica`, `cnae_fiscal_descricao`, `porte`  | —                                    | Só exibidos no resumo da consulta                                             |

- **Nunca usados nem gravados:** `qsa` (sócios e administradores, com nomes e CPF mascarado), `regime_tributario`, `capital_social`, MEI e Simples. Os sócios são dados de pessoas físicas, e o cadastro de clientes não precisa deles (LGPD). O parse descarta esses campos antes de qualquer gravação ou registro em log.
- **A inscrição estadual não vem da Receita** (é estadual) e continua manual.
- **Empresário individual:** a razão social é o nome da pessoa (ex.: "MARISETE DE OLIVEIRA KUR"). O nome fantasia aparece em destaque na tela, porque é como a oficina reconhece o cliente.
- **Texto vazio vale como "não informado":** o parse converte `""` em nulo em todos os campos.

### Cliente — `src/shared/minha-receita/`

- **`MinhaReceitaClient` injetável**, com transporte (`fetch`) e relógio injetáveis, e a operação `company(cnpj)`, que devolve os campos acima já normalizados.
- **Schema Zod** do que é usado, tolerante a campos novos. Os sócios e os demais campos são ignorados.
- **Erros tipados** (`MinhaReceitaError`, com `kind` e `status`):
  - `not_found` (404);
  - `invalid` (400, que não deveria acontecer, porque o CNPJ é validado antes);
  - `unavailable` (5xx ou tempo esgotado);
  - `invalid_response`.
- **Tempo-limite e tentativas:** `MINHA_RECEITA_TIMEOUT_MS` (padrão 10.000), e uma nova tentativa só em 5xx ou tempo esgotado. O serviço é comunitário e não publica limites de uso, então não há repetição agressiva.
- **Variáveis** (`env.ts` e `.env.example`):
  - `MINHA_RECEITA_BASE_URL`, padrão `https://minhareceita.org`; vazio desliga a consulta;
  - `MINHA_RECEITA_TIMEOUT_MS`.
- **Cache:** tabela `cnpj_lookups`, sem empresa, porque os dados são públicos e iguais para todos, com CNPJ, resposta normalizada (sem `qsa`) e data. A validade é de 5 dias, como o `cache-control` da API. Isso reduz a carga num serviço gratuito e responde na hora quando duas empresas consultam o mesmo CNPJ.
- **Logs:** só o CNPJ (dado público), o `kind`, o status e a duração.

### Rota

`POST /customers/cnpj-lookup` `{ cnpj }`, para qualquer membro:

1. Valida o CNPJ (`cnpj.ts`) e procura um cliente da empresa com esse documento. Se existir, responde `409 CUSTOMER_DOCUMENT_TAKEN` com o `customerId`, antes de consultar fora.
2. Usa o cache ou chama o Minha Receita.
3. Devolve os campos do formulário, `registrationStatus` (situação e data), o resumo (natureza jurídica, atividade principal e porte), `dataBatch` e `source` (`cache` ou `api`).

Erros: `404 CNPJ_NOT_FOUND` ("Não encontrado na base da Receita; se o CNPJ é recente, preencha manualmente"), `502 CNPJ_LOOKUP_FAILED` e `503 CNPJ_LOOKUP_UNAVAILABLE` (consulta desligada). **Nenhum deles bloqueia o cadastro manual.**

## Interface

- **Formulário do cliente** (`customer-form.tsx`).
  - **Seletor de tipo Física · Jurídica**, em estilo de abas, no canto superior direito da seção **Dados**, ao lado do título:
    - fica na prop `action` do `SectionCard`, que já posiciona o conteúdo à direita do título;
    - usa o componente `Tabs` de `components/ui/tabs.tsx` (`Tabs`, `TabsList` e `TabsTab`) na variante **`default`**, em pílula, e não na `underline` das abas superiores do cabeçalho (`header-tabs.tsx`);
    - serve só para escolher o valor, sem `TabsPanel`: o corpo da seção troca os campos conforme o tipo. O valor fica ligado ao campo `type` do formulário por `Controller`;
    - rótulos curtos, **Física** e **Jurídica**, para caber ao lado do título no modal; o `aria-label` da lista é "Tipo de cliente";
    - na edição, o seletor aparece desabilitado com o tipo atual, porque o `PATCH` não troca o tipo.
  - **Pessoa física:** como hoje (nome, CPF, celular, e-mail e nascimento).
  - **Pessoa jurídica:**
    - CNPJ com máscara alfanumérica (`AA.AAA.AAA/AAAA-00`), validado no blur;
    - **chave "Preencher pelo CNPJ"** (`Switch` do Shadcn, a adicionar com `pnpm dlx shadcn@latest add switch`) na seção **Dados** do modal de cadastro. A seção hoje se chama "Dados pessoais" e passa a se chamar só **Dados**, para servir aos dois tipos.
      - A chave fica no corpo da seção, logo abaixo do subtítulo, como a caixa **Não informado** do endereço (o canto superior direito é do seletor de tipo), e só aparece em pessoa jurídica.
      - **Ligada** (padrão): um CNPJ válido, no blur, dispara a consulta ao Minha Receita, com "Consultando a Receita…" no campo e o restante do formulário editável. Ligar a chave com um CNPJ válido já digitado dispara a consulta na hora.
      - **Desligada:** nenhuma consulta; o cadastro é todo manual, sem o resumo da Receita.
      - A escolha fica guardada no navegador (`localStorage`, por usuário) e vale para os próximos cadastros.
      - Com a consulta desligada no servidor (`503 CNPJ_LOOKUP_UNAVAILABLE`), a chave fica desabilitada, com a dica "Consulta de CNPJ indisponível".
    - Com a chave ligada, o resultado da consulta:
      - os campos vazios são preenchidos com os dados encontrados; os que o usuário já digitou não são sobrescritos, e um botão **Usar dados da Receita** os substitui, se ele quiser;
      - um resumo abaixo do CNPJ mostra a situação cadastral (selo verde para ATIVA, amarelo com a data para as demais), a natureza jurídica, a atividade principal e "Dados da Receita, lote 12/2026";
      - situação diferente de ATIVA mostra um aviso, mas não impede salvar;
      - o que não veio (rua e número, no exemplo da Fort de France) fica destacado como pendente no endereço;
      - CNPJ já cadastrado abre o mesmo `ConfirmDialog` do documento repetido, com a opção de abrir o cliente existente;
      - não encontrado ou falha: aviso discreto e preenchimento manual;
    - razão social e nome fantasia;
    - inscrição estadual, com a caixa **Isento**;
    - telefone com máscara para fixo e celular;
    - e-mail.
  - Endereço igual nos dois.
  - Trocar o tipo com dados preenchidos pede confirmação (`ConfirmDialog` `warning`) e limpa os campos que não valem no novo tipo.
- **Tabela de clientes:**
  - a coluna CPF vira **CPF/CNPJ**, formatada pelo tipo;
  - o nome mostra o nome fantasia em linha secundária, quando houver;
  - selo "PJ" discreto ao lado do nome.
- **Aviso de documento repetido:** o `ConfirmDialog` atual de CPF repetido passa a falar de "CPF/CNPJ".
- **Combobox de clientes** (usado pela Nova OS do plano 14): mostra o documento formatado e o selo PJ.

## Tarefas

### Backend

- [ ] `src/shared/validation/cnpj.ts` (alfanumérico, DV por ASCII − 48), com testes: CNPJs numéricos válidos e inválidos, alfanuméricos válidos e inválidos, sequências repetidas e letras minúsculas normalizadas. Mesmos casos no frontend.
- [ ] Schema `customers.prisma`: enum `CustomerType`, `document`, `tradeName` e `stateRegistration`, comentários `///` com as CHECK novas.
- [ ] Migração com `db:generate`, ajustada à mão para **renomear** `cpf` (e não apagar e recriar), preencher `type` e trocar as CHECK.
- [ ] DTOs com união discriminada, mapper, repositório (busca por documento alfanumérico e `search_name` com nome fantasia) e tradução do único para `CUSTOMER_DOCUMENT_TAKEN`.
- [ ] Testes unitários (DTO por tipo, busca), e2e (criar os dois tipos, PATCH sem troca de tipo, 409) e integração (CHECK por tipo, único compartilhado entre CPF e CNPJ, migração de uma linha existente).
- [ ] Cliente `src/shared/minha-receita/` (`MinhaReceitaClient`, schema, `MinhaReceitaError`), variáveis `MINHA_RECEITA_*`, tabela `cnpj_lookups` e rota `POST /customers/cnpj-lookup`.
- [ ] Testes do cliente com transporte simulado (**nenhum teste chama a rede**):
  - mapeamento a partir de fixtures (`test/fixtures/minha-receita/`): o CNPJ do Banco do Brasil (endereço completo, número `SN`) e o da Fort de France (logradouro, número e telefones vazios), ambos sem `qsa`;
  - 400, 404, 5xx com uma nova tentativa, tempo esgotado e resposta fora do schema;
  - `qsa` descartado;
  - cache válido por 5 dias.
- [ ] Testes e2e da rota: permissões, CNPJ já cadastrado (409 antes da consulta), 404, 502 e consulta desligada.
- [ ] `pnpm openapi:export` e README do backend.

### Frontend

- [ ] `lib/documents.ts`: `isValidCnpj`, `formatCnpj` e `formatDocument(type, document)`; `lib/masks.ts`: `maskCnpj` (alfanumérica) e `maskLandlineOrMobile`.
- [ ] Schemas de `features/customers/` com a união discriminada e `apiContract`.
- [ ] Formulário: a seção "Dados pessoais" vira **Dados**, com o seletor de tipo **Física · Jurídica** em `Tabs` variante `default` na prop `action` do `SectionCard`, a chave **Preencher pelo CNPJ** (`Switch` do Shadcn, preferência no `localStorage`), a consulta ao Minha Receita, o resumo da situação cadastral e **Usar dados da Receita**. Também a tabela, o aviso de documento repetido e a busca, como descrito.
- [ ] Testes em `test/customers.test.mjs`: CNPJ (os mesmos casos do backend), máscaras, payload por tipo e a mesclagem dos dados consultados (não sobrescrever o que foi digitado).
- [ ] README do frontend.

### Documentação

- [x] Ajustar o plano 13 (fornecedores) para o CNPJ alfanumérico e para reutilizar `cnpj.ts` (feito em 20/12/2026, antes da implementação).
- [ ] Mover este plano para `temp-docs/history/` ao concluir.

## Fora do escopo

- Usar a consulta do Minha Receita no cadastro de fornecedores (plano 13), que já pode reaproveitar `MinhaReceitaClient`.
- Hospedar uma instância própria do Minha Receita, se o serviço público ficar lento ou limitar o uso (basta trocar `MINHA_RECEITA_BASE_URL`).
- Contatos múltiplos por empresa (comprador, financeiro).

## Critério de conclusão

- Um membro cadastra, busca, edita e exclui clientes pessoa física e jurídica. O CNPJ, numérico ou alfanumérico, é validado no blur e pelo backend.
- Os clientes existentes continuam funcionando como pessoa física, sem perda de dados.
- CPF ou CNPJ repetido na empresa recebe `CUSTOMER_DOCUMENT_TAKEN`.
- Com a chave **Preencher pelo CNPJ** ligada, digitar um CNPJ preenche os dados da empresa pelo Minha Receita, sem apagar o que já foi digitado. Com a chave desligada, nenhuma consulta é feita. Dados incompletos ou a falha da consulta não impedem o cadastro.
- Lint, typecheck, testes, e2e, integração e build passando nos dois projetos, com `openapi.json` e READMEs atualizados.
