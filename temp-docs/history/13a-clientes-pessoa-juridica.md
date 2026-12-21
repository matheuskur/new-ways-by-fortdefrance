# 13a — Clientes pessoa jurídica

> **Concluído em 20/12/2026.** Clientes pessoa jurídica (CNPJ alfanumérico, razão social, nome fantasia, inscrição estadual e telefone fixo) com consulta ao Minha Receita direto do navegador. A migração `1_customer_company` foi aplicada ao banco de desenvolvimento, que tinha um cliente (virou `person`), sem diferença entre o banco e o schema. Outros bancos (produção) recebem a migração no próximo `prisma migrate deploy`. Desvios na seção "Desvios da implementação".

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
| `state_registration` | `text` | Só em `company` | Inscrição estadual: 2 a 14 dígitos ou `ISENTO`. Em branco no cadastro, grava `ISENTO` (ajuste de 20/12/2026, sem a caixa **Isento**) | Como gravado; isenta aparece em branco no formulário |
| `phone`              | `text` | Sim         | `person`: celular, como hoje (DDD + 9 + 8 dígitos). `company`: fixo ou celular com DDD (10 ou 11 dígitos) | `(51) 2121-6600` / `(51) 9 9617-4061` |
| `birth_date`         | `date` | Não         | Só em `person`                                                                                            | `dd/mm/aaaa`                   |
| `search_name`        | `text` | Sim         | Passa a incluir o nome fantasia, normalizado junto com o nome                                              | —                              |

- **CHECK na migração** (substituem as do CPF):
  - `type = 'person'`: `document ~ '^\d{11}$'`, `phone ~ '^\d{2}9\d{8}$'`, `trade_name`, `state_registration` nulos;
  - `type = 'company'`: `document ~ '^[A-Z0-9]{12}\d{2}$'`, `phone ~ '^\d{10,11}$'`, `birth_date` nulo e `state_registration` preenchida;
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

- **API REST:** `GET https://minhareceita.org/<cnpj>` (14 caracteres, sem pontuação), resposta JSON com `cache-control: max-age=432000` (5 dias). O MCP devolve o mesmo objeto. **O frontend usa a API REST**, e não o MCP: o MCP é um protocolo para agentes e fica só como ferramenta de desenvolvimento. A API aceita chamadas do navegador (`access-control-allow-origin: *`), e `GET /updated` devolve o lote (`{"message": "2026-12"}`).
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
| `descricao_situacao_cadastral`, `data_situacao_cadastral` | —                                 | Só exibidos: aviso quando a situação não é `ATIVA` (BAIXADA, INAPTA, SUSPENSA, NULA) |
| `natureza_juridica`, `cnae_fiscal_descricao`, `porte`  | —                                    | Só exibidos no resumo da consulta                                             |

- **Nunca usados nem gravados:** `qsa` (sócios e administradores, com nomes e CPF mascarado), `regime_tributario`, `capital_social`, MEI e Simples. Os sócios são dados de pessoas físicas, e o cadastro de clientes não precisa deles (LGPD). O parse descarta esses campos logo após a resposta: não são exibidos, guardados nem registrados. São dados públicos, então trafegarem pelo navegador não expõe nada que já não esteja aberto.
- **A inscrição estadual não vem da Receita** (é estadual) e continua manual.
- **Empresário individual:** a razão social é o nome da pessoa (ex.: "MARISETE DE OLIVEIRA KUR"). O nome fantasia aparece em destaque na tela, porque é como a oficina reconhece o cliente.
- **Texto vazio vale como "não informado":** o parse converte `""` em nulo em todos os campos.

### Consulta no navegador — `lib/minha-receita.ts`

Decidido em 20/12/2026: a consulta vai **direto do navegador**, como o ViaCEP (`lib/viacep.ts`), e não por uma rota do backend.

- `lookupCompany(cnpj, signal)` chama `GET https://minhareceita.org/<cnpj>`, com tempo-limite de 10 s e sem novas tentativas. O lote dos dados (`GET /updated`) ficou de fora: essa rota não envia `access-control-allow-origin`, e o navegador bloqueia a chamada.
- Devolve a empresa normalizada (tabela acima), `null` em 404 ou 400 (não encontrado ou recusado pela base) e lança erro em falha de rede, tempo esgotado, 5xx ou resposta fora do schema.
- **CNPJ já cadastrado:** antes de consultar fora, o hook procura o CNPJ na busca de clientes (`GET /customers?search=<cnpj>`) e, se achar o documento exato, abre o aviso de documento repetido. Se essa busca falhar, a consulta segue, e o backend recusa o repetido ao salvar.
- **Nenhum erro bloqueia o cadastro manual:** não encontrado e falha mostram um aviso sob o CNPJ (a falha também um toast) e liberam o preenchimento.
- **Trocas aceitas ao não passar pelo backend:** sem cache compartilhado entre empresas, sem desligamento central (só a chave de cada usuário) e sem logs no servidor. O volume de consultas de uma oficina é pequeno.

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
    - Com a chave ligada, o resultado da consulta:
      - os campos vazios são preenchidos com os dados encontrados; os que o usuário já digitou não são sobrescritos (o botão **Usar dados da Receita** saiu a pedido do usuário);
      - a situação cadastral aparece num selo ao lado do rótulo do CNPJ (verde para ATIVA, amarelo com a data para as demais); a natureza jurídica e a atividade principal ficam num card "Dados da Receita Federal" no fim da seção Dados;
      - situação diferente de ATIVA mostra um aviso, mas não impede salvar;
      - CNPJ já cadastrado abre o mesmo `ConfirmDialog` do documento repetido, com a opção de abrir o cliente existente;
      - não encontrado ou falha: aviso discreto e preenchimento manual;
    - razão social e nome fantasia;
    - inscrição estadual só com dígitos; em branco, a empresa é isenta;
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

- [x] `src/shared/validation/cnpj.ts` (alfanumérico, DV por ASCII − 48), com testes: CNPJs numéricos válidos e inválidos, alfanuméricos válidos e inválidos (exemplo oficial `12ABC34501DE35`), sequências repetidas e letras minúsculas normalizadas. Mesmos casos no frontend. Também `isValidPhone` (fixo ou celular) em `brazil.ts`.
- [x] Schema `customers.prisma`: enum `CustomerType` (`customer_type`), `document`, `tradeName` e `stateRegistration`, comentários `///` com as CHECK novas.
- [x] Migração `1_customer_company`, escrita a partir do `prisma migrate diff` e ajustada à mão para **renomear** `cpf`, preencher `type` com `person` e trocar as CHECK (`customers_type_check` e `customers_state_registration_check`). Aplicada ao banco de desenvolvimento em 20/12/2026.
- [x] DTOs com união discriminada, mapper, repositório (busca por documento alfanumérico e `search_name` com nome fantasia), tradução do único para `CUSTOMER_DOCUMENT_TAKEN` e `400 CUSTOMER_TYPE_CHANGE` na troca de tipo.
- [x] Testes unitários (DTO por tipo, busca, troca de tipo), e2e (criar os dois tipos, validação por tipo, PATCH sem troca de tipo, 409) e integração (CHECK por tipo, inscrição estadual, único compartilhado entre CPF e CNPJ, busca por nome fantasia e CNPJ alfanumérico).
- [x] `pnpm openapi:export` e README do backend.

### Frontend

- [x] `lib/documents.ts`: `isValidCnpj`, `normalizeCnpj` e `isValidPhone`; `lib/masks.ts`: `maskCnpj` (alfanumérica), `formatCnpj`, `formatDocument(type, document)`, `maskAnyPhone` e `formatAnyPhone`.
- [x] `lib/minha-receita.ts` (`lookupCompany` e `toCompanyRegistration`), com testes de `fetch` simulado e das respostas reais em `test/fixtures/minha-receita/` (Banco do Brasil e Fort de France, com `qsa` vazio).
- [x] Schemas de `features/customers/` com o tipo, `apiContract`, payload por tipo e `mergeCompanyRegistration`.
- [x] Formulário: a seção "Dados pessoais" vira **Dados**, com o seletor de tipo **Física · Jurídica** em `Tabs` variante `default` na prop `action` do `SectionCard`, a chave **Preencher pelo CNPJ** (`Switch` do coss, preferência no `localStorage`), a consulta ao Minha Receita, o selo da situação cadastral ao lado do CNPJ e os demais dados no fim da seção. Também a tabela, o aviso de documento repetido e a busca, como descrito.
- [x] Testes em `test/customers.test.mjs` e `test/minha-receita.test.mjs`: CNPJ (os mesmos casos do backend), máscaras, payload por tipo, normalização da Receita e a mesclagem dos dados consultados (não sobrescrever o que foi digitado).
- [x] README do frontend.

### Documentação

- [x] Ajustar o plano 13 (fornecedores) para o CNPJ alfanumérico e para reutilizar `cnpj.ts` (feito em 20/12/2026, antes da implementação).
- [x] Aplicar a migração `1_customer_company` no banco de desenvolvimento. Nos demais bancos, ela entra no próximo `prisma migrate deploy`.
- [x] Mover este plano para `temp-docs/history/` ao concluir.

## Desvios da implementação (20/12/2026)

- **Consulta do CNPJ no navegador**, e não pelo backend: decisão do usuário durante a implementação. Saíram do plano a rota `POST /customers/cnpj-lookup`, a tabela `cnpj_lookups`, as variáveis `MINHA_RECEITA_*`, o cliente `src/shared/minha-receita/` e os códigos `CNPJ_NOT_FOUND`, `CNPJ_LOOKUP_FAILED` e `CNPJ_LOOKUP_UNAVAILABLE`. A chave **Preencher pelo CNPJ** não tem mais o estado "indisponível no servidor".
- **Código do IBGE não preenchido:** o DTO do endereço não aceita `ibgeCode`, e preenchê-lo exigiria mudar o contrato e a edição do endereço. Fica para quando o ViaCEP também o preencher.
- **Busca por documento** só com termos sem espaços ("Ana 51" continua sendo nome).
- **A chave "Preencher pelo CNPJ" só aparece no cadastro**: na edição, a consulta acharia o próprio cliente como repetido.
- **Sem teste da migração de uma linha existente:** os testes de integração aplicam todas as migrações num banco vazio. A renomeação foi conferida no SQL.
- **Letras vedadas no CNPJ alfanumérico:** não verificado na norma; o validador aceita A–Z.
- **Interface testada pelo usuário até a consulta do CNPJ:** os ajustes de tela (selo ao lado do CNPJ, card da Receita no fim da seção, sem o aviso de campos pendentes, inscrição estadual em branco como isenta) vieram desses testes. O salvamento na tela não foi testado depois da migração.

## Fora do escopo

- Usar a consulta do Minha Receita no cadastro de fornecedores (plano 13), que já pode reaproveitar `lib/minha-receita.ts`.
- Hospedar uma instância própria do Minha Receita, se o serviço público ficar lento ou limitar o uso.
- Contatos múltiplos por empresa (comprador, financeiro).

## Critério de conclusão

- Um membro cadastra, busca, edita e exclui clientes pessoa física e jurídica. O CNPJ, numérico ou alfanumérico, é validado no blur e pelo backend.
- Os clientes existentes continuam funcionando como pessoa física, sem perda de dados.
- CPF ou CNPJ repetido na empresa recebe `CUSTOMER_DOCUMENT_TAKEN`.
- Com a chave **Preencher pelo CNPJ** ligada, digitar um CNPJ preenche os dados da empresa pelo Minha Receita, sem apagar o que já foi digitado. Com a chave desligada, nenhuma consulta é feita. Dados incompletos ou a falha da consulta não impedem o cadastro.
- Lint, typecheck, testes, e2e, integração e build passando nos dois projetos, com `openapi.json` e READMEs atualizados.
