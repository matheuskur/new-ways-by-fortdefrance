# 14 — Veículos, ordens de serviço e configurações da OS

**Prioridade:** alta · **Esforço:** grande (8 a 10 dias) · **Depende de:** planos 11 (clientes, já no `develop`) e 13a (clientes pessoa jurídica). O plano 15 (PDF da OS) depende deste.

## Objetivo

Registrar a entrada de veículos na oficina por ordens de serviço (OS). A OS é o documento de trabalho: identifica o veículo e o cliente, guarda o relato do cliente, os itens a orçar e os itens a executar, acompanha a situação do veículo até a entrega e dá origem ao PDF impresso (plano 15).

O plano também cria a aba **Ordens de serviço** nas configurações. Nela, a empresa define os sistemas externos, as situações, as categorias de itens, os pacotes de itens, os controles, o checklist de revisão e o modo da consulta de placa pela APIBrasil.

## Origem das definições

- **Projeto antigo:** `~/Documentos/code/old-projects/fortdefrance-backend` e `fortdefrance-frontend`, fora do repositório. Por decisão do usuário (20/12/2026), dele vêm **somente**:
  - os itens da OS;
  - as situações configuráveis;
  - o checklist de revisão configurável (e os controles do PDF);
  - o nome e o número do sistema externo;
  - os pacotes de itens de Executar (`ServiceOrderExecutePreset`), incluídos pelo usuário em 20/12/2026.

  Os valores iniciais também vêm do `src/prisma/seed.ts` antigo. As categorias de foto não entram.
- **PDF:** `zexperiments/frontend-next-old/src/app/(pdf)/_reference/os/pdf/` (plano 15).
- **A interface é nova:** nada das telas antigas é reaproveitado, com uma exceção pedida pelo usuário (20/12/2026): o **seletor de situação** do frontend antigo (`fortdefrance-frontend/src/app/(private)/os/pesquisa/_components/service-order-phase-actions.tsx` e `components/service-order-status-badge.tsx`) é a base do `ServiceOrderStatusDialog` (ver "Seletor de situação"). Nada mais do frontend antigo entra.
- **Imagens do veículo:** adiadas pelo usuário em 20/12/2026; o plano 16 está marcado como incompleto e precisa de revisão antes de ser implementado.

## Decisões do usuário

- **Veículo é um cadastro próprio**, com placa única por empresa. A OS aponta para o veículo e para o cliente, e guarda os dados daquela entrada (KM).
- **O veículo não guarda cliente** (20/12/2026). A relação vem das OS: quem trouxe o veículo é o cliente da última OS dele, e os veículos de um cliente são os das OS desse cliente.
- **O formato da placa não é gravado** (20/12/2026). Ele é reconhecido pelo texto da placa.
- **Configurações da OS editáveis pela empresa**, numa aba própria das configurações, neste plano (20/12/2026).
- **O modo da APIBrasil** (desativado, homologação ou produção) é escolhido nessa aba (20/12/2026).
- **Aviso aos superusuários** quando os créditos da APIBrasil acabam (19/12/2026) e quando o saldo fica abaixo de R$ 10,00 (20/12/2026).
- **Sistemas externos cadastrados nas configurações** (20/12/2026): o sistema padrão é escolhido num menu que tem a opção **Cadastrar novo**.
- **Pacotes de itens de Executar neste plano** (20/12/2026).
- **Numeração interna sequencial** (20/12/2026): a chave da OS é `(organization_id, id)`, com `id` inteiro sequencial por empresa.
- **Clientes pessoa jurídica** num plano anterior, o 13a (20/12/2026).
- **Controles e checklist de revisão editáveis** nas configurações, com incluir, editar, remover e reordenar (20/12/2026).
- **Toda lista ordenada é arrastável** com o mesmo padrão de animação e usabilidade da lista de grupos das taxas (`sortable-brand-list.tsx`), extraído para um componente comum (20/12/2026). Ver "Listas arrastáveis".
- **Seletor de situação baseado no do sistema antigo** (20/12/2026), única peça do frontend antigo reaproveitada.
- **Vários layouts de pátio** (20/12/2026): o plano implementa cinco, lado a lado, para o usuário escolher um depois; os demais são removidos. A busca de OS fica numa aba **Pesquisa** própria, em tabela convencional.
- **A placa aparece desenhada como no PDF** (Mercosul ou antiga) na pesquisa de OS e em todas as telas (20/12/2026).

## Glossário

| Termo                    | Significado                                                                                                              | Onde fica                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| **Prisma**               | Número da placa numerada colocada no veículo durante a estadia, impresso em destaque. É reutilizado                      | `service_orders.prisma_number`                     |
| **Número da OS**         | Número interno sequencial da OS na empresa (1, 2, 3…), exibido com ao menos 4 dígitos: "OS 0042"                          | `service_orders.id`                                |
| **Sistema externo**      | ERP onde a oficina também lança a OS ("SINOS"). A empresa cadastra os seus, e o PDF mostra "OS SINOS"                      | `external_systems`                                 |
| **Número externo**       | Número da OS nesse sistema                                                                                               | `service_orders.external_system_number`            |
| **Corta-corrente**       | Local do corta-corrente do veículo, impresso em vermelho                                                                 | `vehicles.kill_switch_location`                    |
| **Tipo**                 | `normal`, `rapida` (PDF de uma página) ou `revisao` (inclui o checklist de revisão)                                      | `service_orders.type`                              |
| **Situação**             | Etapa da OS, configurável: ENTRADA, AGUARDANDO DIAGNÓSTICO, ENTREGUE…                                                    | `service_order_statuses`                           |
| **Relato do cliente**    | Itens relatados, com as colunas V (verificado) e S (solucionado)                                                          | itens `customer_report`                            |
| **A orçar**              | Peças e serviços observados, só com número e descrição                                                                    | itens `quote`                                      |
| **Executar**             | Peças e serviços aprovados, com as colunas E, Ped, Sep e Sis                                                              | itens `execute`                                    |
| **Pacote de itens**      | Lista pronta de itens de Executar, adicionada de uma vez à OS (ex.: "Revisão")                                            | `service_order_execute_presets`                    |
| **Categoria do item**    | Define quais colunas de marcação ficam **desabilitadas** (cinza) naquela linha do PDF                                    | `service_order_item_categories`                    |
| **Controles**            | Caixas impressas depois do relato (grupo `admin`) e do executar (grupo `execute`), em branco ou com espaço para data     | `service_order_controls`                           |
| **Checklist de revisão** | Itens R1, R2… com resultado OK / NÃO OK / NÃO POSSUI, em branco ou com pergunta                                          | `review_checklist_items`                           |

## Entidades

Todas por empresa (`organization_id text`, FK com `on delete cascade`), com IDs `uuid(7)`, **exceto a OS**, cuja chave é `(organization_id, id)` com `id` inteiro sequencial (ver "Numeração interna"). As editáveis têm `created_at`, `updated_at`, `created_by` e `updated_by`. Os modelos ficam em dois arquivos novos: `prisma/schema/service-orders.prisma` (veículos, OS e itens) e `prisma/schema/service-order-settings.prisma` (configurações).

### `vehicles`

Campos definidos pelo usuário em 20/12/2026: os que a consulta de placa **Agregados Simples** devolve ([consultas-placa/README.md](consultas-placa/README.md)), mais o país de fabricação deduzido do chassi e o corta-corrente, que é da oficina. Entre parênteses, o campo da resposta da API.

Saíram do veículo combustível, número do motor, cilindradas e descrição do motor: vinham da Agregados Completa (plano de 19/12/2026) e a Simples não os traz.

| Coluna                  | Tipo   | Obrigatório | Regra                                                                                                   | Exibição             |
| ----------------------- | ------ | ----------- | ------------------------------------------------------------------------------------------------------- | -------------------- |
| `plate`                 | `text` | Sim         | Placa **como está no carro**, 7 caracteres, maiúsculas, sem hífen: antiga `^[A-Z]{3}\d{4}$` ou Mercosul `^[A-Z]{3}\d[A-Z]\d{2}$` | Placa desenhada no formato reconhecido |
| `mercosul_plate`        | `text` | Sim         | Forma Mercosul da placa, calculada pelo backend em toda criação e edição (nunca vem do DTO). Serve só para a unicidade e a busca | —                    |
| `brand`                 | `text` | Sim         | Marca (`marca.fabricante`), maiúsculas, até 40 caracteres                                               | Como gravado         |
| `model`                 | `text` | Sim         | Modelo (`marca.modelo`), maiúsculas, até 60 caracteres                                                  | Como gravado         |
| `chassis`               | `text` | Não         | Chassi (`chassi`): 17 caracteres do VIN, sem I, O e Q (`^[A-HJ-NPR-Z0-9]{17}$`)                         | Como gravado         |
| `color`                 | `text` | Não         | Cor (`cor`), maiúsculas, até 30 caracteres. A Simples devolve com inicial maiúscula ("Prata")          | Como gravado         |
| `year`                  | `text` | Não         | Ano de fabricação e ano do modelo num campo só, `AAAA/AAAA` (`ano.fabricacao`/`ano.modelo`), com o ano do modelo igual ao de fabricação ou um a mais | `2023/2024`          |
| `manufacturing_country` | `text` | Não         | País de fabricação, até 40 caracteres, maiúsculas. **Deduzido do chassi** (ver abaixo), editável         | Como gravado         |
| `kill_switch_location`  | `text` | Não         | Local do corta-corrente, até 255 caracteres, maiúsculas. Não vem da API                                 | Em vermelho no PDF   |
| `deleted_at`/`_by`      | —      | Não         | Exclusão lógica                                                                                         | —                    |

- Só placa, marca e modelo são obrigatórios, porque o cadastro manual continua possível quando a consulta está desativada, falha ou não encontra a placa. Os campos vindos da API ficam editáveis.
- `check` na migração: `plate`, `chassis` e `year` com as expressões acima e `mercosul_plate ~ '^[A-Z]{3}\d[A-Z]\d{2}$'`. A regra entre os dois anos fica no DTO.
- **País de fabricação pelo chassi** (usuário, 20/12/2026): os dois primeiros caracteres do VIN (o início do WMI, ISO 3779) indicam o país, por uma tabela de faixas em `src/shared/validation/vin.ts` (`countryFromVin`): `1`, `4` e `5` Estados Unidos, `2` Canadá, `3A`–`3W` México, `9A`–`9E` e `93`–`99` Brasil, `8A`–`8E` Argentina, `J` Japão, `K` Coreia do Sul, `L` China, `W` Alemanha, `Z` Itália, e assim por diante. Os nomes seguem os da Completa, em maiúsculas ("CHINA", "ESTADOS UNIDOS"), e conferem com as duas respostas reais dela (`LC0…` → CHINA; `1HG…` → ESTADOS UNIDOS). Faixa desconhecida ou chassi inválido deixam o campo vazio. O país é sugerido no formulário ao preencher ou trocar o chassi, na consulta ou à mão, e continua editável.
- O chassi não é único: um erro de digitação ou da API não pode impedir o cadastro. A tela avisa quando outro veículo da empresa tem o mesmo chassi.
- **O formato da placa não é gravado.** O PDF e as telas o reconhecem pelo texto da placa, com a mesma expressão do PDF antigo (`getVehiclePlateFormat`): letra na 5ª posição indica Mercosul, e dígito indica placa antiga. A função fica em `features/vehicles/utils/plate.ts` e é usada pelo `VehiclePlateBadge` e pelo PDF.
- **A placa antiga e a Mercosul são o mesmo veículo:** `JCJ1881` e `JCJ1I81` (o 5º caractere troca o dígito 0–9 pela letra A–J). Por isso, a unicidade e a busca usam `mercosul_plate`, calculada por `toMercosulPlate` (`src/shared/validation/plate.ts`).
  - Cadastrar `JCJ1881` com `JCJ1I81` já cadastrado dá `409 VEHICLE_PLATE_TAKEN`.
  - Quando o carro troca a placa cinza pela Mercosul, basta editar `plate`; `mercosul_plate` continua igual.
  - A alternativa sem `mercosul_plate` seria um índice único por expressão na migração. Ela foi descartada porque o Prisma não representa esse índice e tentaria removê-lo na próxima migração gerada.
- **Sem cliente no veículo:** a relação vem das OS (`service_orders.customer_id`), consultada pela placa ou pelo cliente.
  - Não há dono para manter atualizado nem troca de proprietário a registrar.
  - Um veículo sem OS não tem cliente. Isso não é um problema, porque o veículo nasce no fluxo da Nova OS.
  - Índice em `service_orders (organization_id, customer_id)` para a consulta por cliente.
- Único parcial `(organization_id, mercosul_plate) where deleted_at is null`, com `409 VEHICLE_PLATE_TAKEN` e o `vehicleId` existente.

### `service_orders`

| Coluna                   | Tipo          | Obrigatório | Regra                                                                                          |
| ------------------------ | ------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `organization_id`        | `text`        | Sim         | Primeira parte da chave primária e FK para a empresa                                           |
| `id`                     | `int`         | Sim         | Segunda parte da chave primária: número interno da OS na empresa, a partir de 1, sem reutilização |
| `vehicle_id`             | `uuid`        | Sim         | FK para `vehicles`, `restrict`                                                                 |
| `customer_id`            | `uuid`        | Sim         | Cliente **desta** OS (sugerido pelo cliente da última OS do veículo e editável), FK `restrict` |
| `type`                   | enum          | Sim         | `normal`, `rapida` ou `revisao`                                                                |
| `status_id`              | `uuid`        | Sim         | Situação atual, FK para `service_order_statuses` da mesma empresa, `restrict`                  |
| `stage`                  | enum          | Sim         | `open`, `delivered` ou `canceled`, copiado da etapa da situação em toda mudança (ver "Situações") |
| `prisma_number`          | `int`         | Sim         | De 1 a 999. Único entre as OS em `open` da empresa                                             |
| `external_system_id`     | `uuid`        | Não         | Sistema externo da OS, FK para `external_systems` da mesma empresa, `restrict`. Vem preenchido com o sistema padrão e pode ser trocado por outro ativo |
| `external_system_number` | `int`         | Não         | Número da OS no sistema externo, a partir de 1                                                 |
| `odometer`               | `int`         | Sim         | KM de entrada, de 0 a 2.000.000                                                                |
| `entered_at`             | `timestamptz` | Sim         | Data de entrada; padrão `now()`, editável para lançar entradas atrasadas                        |
| `closed_at`              | `timestamptz` | Não         | Data de entrega ou de cancelamento. Preenchida se e somente se `stage <> 'open'`               |
| `notes`                  | `text`        | Não         | Observações internas, até 2.000 caracteres (não saem no PDF)                                   |
| `deleted_at`/`_by`       | —             | Não         | Exclusão lógica (OS aberta por engano)                                                         |

- Único parcial `(organization_id, prisma_number) where stage = 'open' and deleted_at is null`, com `409 SERVICE_ORDER_PRISMA_TAKEN` e o id da OS que usa o número.
- **Sistema externo** (definição do projeto antigo: `externalSystemName` + `externalSystemNumber`, únicos juntos). Aqui o nome vira um cadastro (`external_systems`), e a OS guarda a referência:
  - único parcial `(organization_id, external_system_id, external_system_number) where external_system_number is not null and deleted_at is null`, com `409 SERVICE_ORDER_EXTERNAL_NUMBER_TAKEN`;
  - a numeração de cada sistema é independente: trocar de sistema não colide com os números do anterior;
  - sem nenhum sistema cadastrado, a tela esconde o campo de número, e a OS fica com os dois nulos.
- `check`: `id >= 1`, `prisma_number between 1 and 999`, `odometer >= 0`, `external_system_number >= 1`, `external_system_number is null or external_system_id is not null`, `(stage = 'open') = (closed_at is null)` e `closed_at >= entered_at`.

### Numeração interna

A OS é identificada pelo par `(organization_id, id)`. O `id` é o número da OS na empresa: 1, 2, 3…, sem lacunas causadas por falhas e sem reutilização.

- **Contador:** tabela `organization_sequences`, com chave `(organization_id, name)` e as colunas `name` (`service_order`) e `last_value`.
  - Criar uma OS faz, **na mesma transação** do `create`, um `upsert` do contador com `last_value: { increment: 1 }`. O Prisma gera um `insert ... on conflict do update ... returning`, um comando só e atômico. A linha do contador fica bloqueada até o fim da transação, então criações simultâneas na mesma empresa esperam a vez e recebem números diferentes.
  - Se a criação falhar (Prisma ocupado, validação), a transação desfaz também o incremento: o número não se perde.
  - Uma OS excluída logicamente mantém o número, e ele não volta a ser usado.
  - A alternativa `max(id) + 1` com `runSerializable` foi descartada: geraria repetições sob concorrência, e um número poderia voltar depois de uma exclusão física.
- **Exceção à regra de IDs do backend** (`@default(uuid(7))`, pedida pelo usuário): a OS usa `@@id([organizationId, id])` com `id Int` preenchido pelo service a partir do contador, sem default no banco. Registrar a exceção no `backend-nestjs/AGENTS.md`.
- **Tabelas filhas** (`service_order_items`) referenciam a OS pela chave composta `(organization_id, service_order_id)`.
- **Rotas e URLs** usam o número: `/service-orders/42` e `/ordens-de-servico/42`. A empresa vem sempre da sessão, então o mesmo número em outra empresa é outra OS, e a resposta é 404.
- **Exibição:** "OS 0042" (`formatServiceOrderNumber`, com ao menos 4 dígitos, como no projeto antigo), no pátio, no detalhe, nas tabelas, nas buscas e no título do PDF.

### `service_order_items`

Os itens seguem a definição do projeto antigo: cada lista é numerada a partir de 1 (o "Nº" do PDF), e o relato e o executar têm categoria obrigatória. O projeto antigo guardava as listas em JSON na OS; aqui elas ficam numa tabela, para a categoria ser uma chave estrangeira, e não um nome solto.

| Coluna             | Tipo   | Obrigatório | Regra                                                                                 |
| ------------------ | ------ | ----------- | ------------------------------------------------------------------------------------- |
| `organization_id`  | `text` | Sim         | Parte da FK composta para a OS                                                        |
| `service_order_id` | `int`  | Sim         | FK composta `(organization_id, service_order_id)` para `service_orders`, `cascade`    |
| `kind`             | enum   | Sim         | `customer_report`, `quote` ou `execute`                                               |
| `number`           | `int`  | Sim         | Número do item na lista, de 1 a n, sem lacunas. Define a ordem. Único em `(service_order_id, kind, number)` |
| `description`      | `text` | Sim         | Até 1.000 caracteres, gravado em maiúsculas (`pt-BR`)                                 |
| `category_id`      | `uuid` | Depende     | Obrigatório em `customer_report` e `execute`; nulo em `quote`. FK para uma categoria do mesmo `kind` e da mesma empresa |

- `check`: `number >= 1` e `(kind = 'quote') = (category_id is null)`. A coerência entre o `kind` do item e o da categoria e a numeração sem lacunas ficam no service (`ITEM_CATEGORY_INVALID` e 400).
- Os itens são gravados junto com a OS: `PATCH /service-orders/:id` recebe as três listas completas, e o repositório apaga e recria os itens da OS numa transação. Assim não há reordenação linha a linha, nem único `deferrable`.
- Os itens de *A orçar* não têm categoria nem motivo: o PDF imprime "-" no Nº e "Solicitação Cliente" no motivo, como no antigo (plano 15).
- Uma categoria arquivada continua válida nos itens que já a usam e não pode ser escolhida em itens novos.

## Configurações da OS

Tudo nesta seção é editável na aba **Ordens de serviço** das configurações (`/configuracoes/ordens-de-servico`), por empresa.

- **Leitura:** qualquer membro, porque os seletores da OS dependem delas.
- **Edição:** só `owner` e `admin`.
- **Valores iniciais:** vêm do seed do projeto antigo, listados em cada tabela abaixo.

### `service_order_settings` (uma linha por empresa)

| Coluna                 | Tipo   | Regra                                                                                               | Padrão      |
| ---------------------- | ------ | --------------------------------------------------------------------------------------------------- | ----------- |
| `organization_id`      | `text` | Chave primária e FK para a empresa                                                                  | —           |
| `default_external_system_id` | `uuid` | Sistema externo padrão das OS novas, FK para `external_systems` ativos da empresa. Nulo deixa o sistema em branco na Nova OS | nulo        |
| `plate_lookup_mode`    | enum   | `disabled`, `homolog` ou `production` (ver "Consulta da placa")                                     | `disabled`  |
| Datas e autoria        | —      | `updated_at` e `updated_by`                                                                         | —           |

### `external_systems` — Sistemas externos

| Coluna        | Regra                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| `name`        | Até 50 caracteres, maiúsculas, único entre os ativos da empresa (`409 SETTING_NAME_TAKEN`)                    |
| `position`    | Ordem no menu                                                                                                |
| `archived_at` | Remover um sistema usado por alguma OS o arquiva: as OS antigas mantêm o nome, e ele some dos menus. Arquivar o sistema padrão limpa `default_external_system_id` |

- Renomear um sistema muda o nome em todas as OS dele, inclusive nas antigas: é uma correção de cadastro, não um sistema novo. Para trocar de ERP, cadastra-se um sistema novo.
- Sem valor inicial: cada empresa cadastra os seus. Na Fort de France, "SINOS".

### `service_order_statuses` — Situações

Definição do projeto antigo (`ServiceOrderStatusType`: nome único, cor, posição e marcação `protected`), com uma **etapa** que diz ao sistema o que cada situação significa. O antigo dependia do nome, e o sistema precisa saber o que é entrada, entrega e cancelamento para o Prisma, os indicadores e a data de saída.

| Coluna      | Tipo   | Regra                                                                                                             |
| ----------- | ------ | ----------------------------------------------------------------------------------------------------------------- |
| `name`      | `text` | Até 50 caracteres, maiúsculas, único na empresa                                                                   |
| `color`     | `text` | Hex `#RRGGBB` (`check`), usada no selo da situação                                                                |
| `stage`     | enum   | `entry`, `progress`, `delivered` ou `canceled`                                                                    |
| `protected` | `bool` | As três situações do sistema (`entry`, `delivered` e `canceled`, uma de cada) são protegidas: podem ser renomeadas e recoloridas, mas não removidas nem mudar de etapa |
| `position`  | `int`  | Ordem nos seletores e nos filtros, a partir de 1                                                                  |

- As situações criadas pela empresa são sempre `progress` e não protegidas, por exemplo "AGUARDANDO DIAGNÓSTICO", "AGUARDANDO PEÇA" e "EM EXECUÇÃO".
- Único parcial `(organization_id, stage) where stage <> 'progress'`: exatamente uma situação de entrada, uma de entrega e uma de cancelamento.
- Remover uma situação em uso por alguma OS é recusado (`409 STATUS_IN_USE`, com a contagem).
- **Efeito na OS:**
  - `entry` e `progress` deixam a OS em `open`;
  - `delivered` e `canceled` preenchem `closed_at` (padrão: agora, editável);
  - voltar de `delivered` ou `canceled` para `open` limpa `closed_at` e confere o Prisma de novo (`SERVICE_ORDER_PRISMA_TAKEN`);
  - toda OS nasce na situação `entry`.
- **Indicadores da sidebar:** "Entradas hoje" conta `entered_at` de hoje; "Saídas hoje" conta `closed_at` de hoje com `stage = 'delivered'`, sem contar as canceladas.

Valores iniciais (seed antigo):

| Nome      | Cor       | Etapa       | Protegida |
| --------- | --------- | ----------- | --------- |
| ENTRADA   | `#3B82F6` | `entry`     | Sim       |
| ENTREGUE  | `#22C55E` | `delivered` | Sim       |
| CANCELADA | `#EF4444` | `canceled`  | Sim       |

### `service_order_item_categories` — Categorias de itens

Definição do projeto antigo (`ServiceOrderCustomerReportType` e `ServiceOrderExecuteType`, com `hiddenBlocks` e `protected`), unificada numa tabela com `kind`.

| Coluna           | Regra                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `kind`           | `customer_report` ou `execute`                                                                          |
| `name`           | Até 50 caracteres, maiúsculas, único entre as não arquivadas de `(organization_id, kind)`               |
| `disabled_cells` | Array de enum. Em `customer_report`: `verification` (V) e `resolution` (S). Em `execute`: `execution` (E), `supplier_order` (Ped), `stock_separation` (Sep) e `system_entry` (Sis). `check` confere o conjunto pelo `kind` |
| `protected`      | Não pode ser removida nem arquivada; o nome e as células podem mudar                                    |
| `position`       | Ordem nos seletores                                                                                     |
| `archived_at`    | Remover uma categoria em uso a arquiva: os itens antigos a mantêm, e ela some dos seletores             |

Valores iniciais (seed antigo):

| Lista   | Nome                   | Células desabilitadas | Protegida |
| ------- | ---------------------- | --------------------- | --------- |
| Relato  | SOLICITAÇÃO            | S                     | Sim       |
| Relato  | PROBLEMA               | —                     | Sim       |
| Executar | PRODUTO               | —                     | Sim       |
| Executar | SERVIÇO               | —                     | Sim       |
| Executar | PRODUTO NÃO COBRADO   | Ped, Sep              | Não       |
| Executar | SERVIÇO OCULTO SISTEMA | Ped, Sep             | Não       |
| Executar | SERVIÇO GRATUITO      | Ped, Sep              | Não       |

### `service_order_execute_presets` — Pacotes de itens

Definição do projeto antigo (`ServiceOrderExecutePreset`: nome e itens com categoria e descrição). Os itens ficam numa tabela filha, para a categoria ser uma chave estrangeira.

| Tabela                                | Coluna        | Regra                                                                                       |
| ------------------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `service_order_execute_presets`       | `name`        | Até 100 caracteres, único na empresa                                                        |
|                                       | `position`    | Ordem no menu **Adicionar pacote**                                                          |
| `service_order_execute_preset_items`  | `preset_id`   | FK `cascade`                                                                                |
|                                       | `number`      | Ordem no pacote, de 1 a n                                                                   |
|                                       | `description` | Até 1.000 caracteres, maiúsculas                                                            |
|                                       | `category_id` | Obrigatória, categoria de **Executar** da mesma empresa                                     |

- **Uso na OS:** o botão **Adicionar pacote** do Executar acrescenta os itens do pacote ao fim da lista, com a numeração continuada. Os itens viram itens comuns da OS: editar ou excluir o pacote depois não muda as OS em que ele já foi usado.
- **Categoria em pacote:** uma categoria usada em algum pacote não pode ser removida nem arquivada (`409 CATEGORY_IN_PRESET`, com o nome dos pacotes). É preciso trocá-la no pacote antes.

Valor inicial (seed antigo):

| Pacote  | Nº | Categoria        | Descrição                                 |
| ------- | -- | ---------------- | ----------------------------------------- |
| Revisão | 1  | SERVIÇO GRATUITO | CARIMBO DE REVISÃO NO MANUAL DO VEÍCULO   |
| Revisão | 2  | SERVIÇO GRATUITO | CALIBRAR PNEUS                            |
| Revisão | 3  | PRODUTO          | LIMPA-VIDROS                              |

### `service_order_controls` — Controles

Definição do projeto antigo (`ServiceOrderReviewCheck`).

| Coluna     | Regra                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------- |
| `group`    | `admin` (impresso depois do relato) ou `execute` (impresso depois do executar)                      |
| `label`    | Até 100 caracteres, maiúsculas                                                                      |
| `type`     | `blank` (caixa pequena em branco) ou `date` (caixa larga com "/")                                   |
| `position` | Ordem da esquerda para a direita, única em `(organization_id, group, position)`                     |

Valores iniciais (seed antigo):

| Grupo    | Rótulo             | Tipo    |
| -------- | ------------------ | ------- |
| admin    | OS REVISADA        | `blank` |
| admin    | INSPEÇÃO ENTREGA   | `blank` |
| admin    | CLIENTE AVISADO    | `blank` |
| admin    | BUSCA QUANDO       | `date`  |
| admin    | PREVISÃO ENTREGA   | `date`  |
| execute  | TORQUE RODAS       | `blank` |
| execute  | MARCAÇÃO PARAFUSOS | `blank` |
| execute  | LIBERADO MECÂNICO  | `blank` |

### `review_checklist_items` — Checklist de revisão

Definição do projeto antigo (`ServiceOrderReviewItem`). O checklist só é impresso nas OS do tipo `revisao`.

| Coluna         | Regra                                                                                |
| -------------- | ------------------------------------------------------------------------------------ |
| `label`        | Até 255 caracteres                                                                   |
| `emphasis`     | Nulo (normal), `strong` (negrito) ou `history` (itálico sublinhado: verificado no escritório) |
| `result_type`  | `check` (OK / NÃO OK / NÃO POSSUI), `blank` (célula em branco) ou `question`         |
| `result_label` | Obrigatório se e somente se `result_type = question` (`check` na migração), até 100 caracteres |
| `position`     | Define R1, R2… no PDF; única na empresa                                              |

Valores iniciais (seed antigo, nesta ordem):

| R  | Rótulo                                                  | Resultado                 | Ênfase    |
| -- | ------------------------------------------------------- | ------------------------- | --------- |
| 1  | Histórico correia dentada                               | `blank`                   | `history` |
| 2  | Histórico fluído transmissão automática (se automático) | `blank`                   | `history` |
| 3  | Histórico filtro combustível (20.000 km)                | `blank`                   | `history` |
| 4  | Histórico velas ignição                                 | `blank`                   | `history` |
| 5  | Ar-condicionado está gelando?                           | `check`                   | —         |
| 6  | Freio de estacionamento                                 | `check`                   | —         |
| 7  | Buzina                                                  | `check`                   | —         |
| 8  | Painel de instrumentos - luzes/avisos                   | `blank`                   | —         |
| 9  | Iluminação dianteira                                    | `check`                   | `strong`  |
| 10 | Palhetas dianteiras                                     | `check`                   | —         |
| 11 | Iluminação traseira                                     | `check`                   | `strong`  |
| 12 | Palheta traseira                                        | `check`                   | —         |
| 13 | Nível arrefecimento do motor                            | `check`                   | —         |
| 14 | Estado do líquido de arrefecimento                      | `check`                   | —         |
| 15 | Nível do líquido lava-vidros                            | `check`                   | —         |
| 16 | Nível óleo do motor                                     | `check`                   | —         |
| 17 | Nível fluído de freio                                   | `check`                   | —         |
| 18 | Teste qualidade fluído de freio                         | `question` ("Umidade:")   | —         |
| 19 | Nível fluído direção hidráulica                         | `check`                   | —         |
| 20 | Estado fluído direção hidráulica                        | `check`                   | —         |
| 21 | Filtro de ar do motor                                   | `check`                   | `strong`  |
| 22 | Estado da(s) correia(s) de acessórios                   | `check`                   | —         |
| 23 | Vazamento óleo do motor                                 | `check`                   | —         |
| 24 | Vazamento óleo transmissão                              | `check`                   | —         |
| 25 | Vazamento óleo direção hidráulica                       | `check`                   | —         |
| 26 | Vazamento arrefecimento do motor                        | `check`                   | —         |
| 27 | Vazamento fluído de freio                               | `check`                   | —         |
| 28 | Suspensão dianteira                                     | `check`                   | —         |
| 29 | Coifas (tulipa / caixa de direção / homocinéticas)      | `check`                   | —         |
| 30 | Freio dianteiro                                         | `check`                   | —         |
| 31 | Suspensão traseira                                      | `check`                   | —         |
| 32 | Freio traseiro                                          | `check`                   | —         |

### Regras comuns às configurações

- **Valores iniciais:** `src/shared/database/seeds/service-order-defaults.data.ts` reúne as tabelas acima. A mesma função (`ensureServiceOrderDefaults(organizationId)`) é chamada:
  - pelo seed (`pnpm db:seed`) para as empresas existentes;
  - na criação de empresa (hook `after` do `createOrganization` e criação pelo superusuário).

  Ela só cria o que falta (empresa sem configurações, sem situações etc.), então rodar de novo não duplica nada.
- **Salvar uma lista:** cada lista é salva inteira, na ordem final. Itens com `id` são atualizados, os sem `id` são criados e os ausentes são removidos ou, se estiverem em uso, arquivados ou recusados conforme a tabela. Tudo roda numa transação `runSerializable`, que também refaz as posições de 1 a n.
- **O PDF usa as configurações vigentes na hora da impressão.** Reimprimir uma OS antiga depois de mudar o checklist sai com o checklist novo. Isso é aceitável, porque o PDF é um formulário preenchido à mão. Guardar uma cópia por OS fica nas evoluções.

## Consulta da placa — APIBrasil (Agregados Simples)

A placa preenche os dados do veículo pela APIBrasil, endpoint **Agregados Simples** (trocado em 20/12/2026; antes, Agregados Completa, a R$ 0,08). Cobra **R$ 0,02** por consulta (resposta real de 20/12/2026: `tax: "0,020"`, `valor_consulta: 0.02`). A análise das respostas e a especificação do fornecedor estão em [consultas-placa/README.md](consultas-placa/README.md).

**Resposta (`data`), pelo catálogo e pela resposta real do BYD `JCJ1I81` ([JCJ1I81-simples.json](consultas-placa/JCJ1I81-simples.json)):** `tipo` ("Automovel"), `marca.fabricante`, `marca.modelo`, `ano.fabricacao`, `ano.modelo`, `estado.municipio`, `estado.uf`, `cor`, `chassi` e `placa`. Na real veio também `marca.modelo_bruto`. Não traz combustível, motor, cilindradas (que por isso saíram do veículo), país de fabricação (deduzido do chassi), a forma Mercosul da placa, `documento_faturado` nem `historicoRouboFurto`. O envelope é o mesmo da Completa (`error`, `message`, `balance`, `balance_before`, `tax`, `valor_consulta`, `api_limit_for`, `homolog` e o bloco `user`).

**Chamada.** `POST https://gateway.apibrasil.io/api/v2/consulta/veiculos/credits`, com `Authorization: Bearer <token>` e o corpo `{ "tipo": "agregados-simples", "placa": "JCL8J20", "homolog": false }`.

### Modo da consulta (configurações da empresa)

`service_order_settings.plate_lookup_mode`, escolhido na aba **Ordens de serviço**:

| Modo         | Efeito                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `disabled`   | Nenhuma consulta. A Nova OS não chama a API e o cadastro do veículo é manual. **Padrão** de toda empresa          |
| `homolog`    | Chama a API com `homolog: true`. Sem custo, mas a resposta é sempre o mesmo veículo fictício (VW CrossFox 2007/2007 prata, placa `INT8236`), seja qual for a placa. Serve para testar o fluxo |
| `production` | Chama a API com `homolog: false`. Cada placa nova custa R$ 0,02 dos créditos do sistema, com cache e limite diário |

- **Token:** é do sistema e fica no ambiente (`APIBRASIL_TOKEN`). Sem ele, a aba mostra "Token da APIBrasil não configurado no servidor" e desabilita as opções diferentes de `disabled`; a rota responde `503 PLATE_LOOKUP_UNAVAILABLE`.
- **Proteção do ambiente de desenvolvimento:** `APIBRASIL_ALLOW_PRODUCTION` (padrão `true` com `NODE_ENV=production` e `false` nos demais). Com `false`, uma empresa em `production` é consultada em homologação, e a aba avisa: "Produção bloqueada neste servidor; as consultas usam homologação." Assim, uma cópia do banco de produção rodando localmente não gasta créditos.
- **Mudar para `production`** pede confirmação (`ConfirmDialog` `warning`) informando o custo por consulta e o limite diário.
- Respostas de homologação **não** são gravadas em `plate_lookups`, porque são fictícias e não custam nada. Por isso, o cache e o limite diário só olham consultas de produção.

### Cliente — `src/shared/apibrasil/`

O cliente é infraestrutura reutilizável, porque a APIBrasil tem outras consultas (CPF, CNPJ, CEP) que podem ser usadas depois. Ele fica fora do domínio de veículos.

- **Serviço injetável:** `ApiBrasilClient`, com o transporte HTTP (`fetch`), o relógio e a espera também injetáveis, para os testes simularem tempo esgotado e recuo sem esperar de verdade.
- **Operação tipada:** `vehicleAggregates(placa, { homolog })`, com `homolog` obrigatório, vindo do modo da empresa (e de `APIBRASIL_ALLOW_PRODUCTION`). Devolve `{ data, cost, homolog, message }`.
- **Validação da resposta:** os tipos do corpo e da resposta saem de schemas Zod (`z.infer`), sem `any`.
  - O envelope é estrito.
  - Em `data`, só os campos usados são obrigatórios; os demais são opcionais e nulos, e campos novos da API são ignorados.
  - Os tipos de `data` saem do catálogo e da resposta real, que concordam: anos como texto. O schema aceita ano numérico também, por segurança. `marca.modelo_bruto` é opcional (só na real), e texto vazio (`estado.municipio: ""`) vale como ausente.
  - `valor_consulta` vem como **número** (`0.02`), ao contrário de `tax`, que é texto; o custo registrado sai de `tax`, pelo `parseApiBrasilDecimal`.
- **Retorno conferido em duas etapas:**
  1. o status HTTP;
  2. `error === false` no corpo, **inclusive com HTTP 200**, porque a APIBrasil devolve erro no corpo com status 200.

  Só depois disso o cliente lê `data`. Uma resposta que não passa no schema também é erro (`invalid_response`), e nunca um sucesso parcial.
- **Erro próprio:** `ApiBrasilError`, com `kind`, `status` (HTTP) e `message` da API.

  | `kind`                | Quando                                        | Repete?                         | Resposta da nossa API                                   |
  | --------------------- | --------------------------------------------- | ------------------------------- | ------------------------------------------------------- |
  | `insufficient_credit` | HTTP **402**                                  | Nunca (terminal, exige recarga) | `503 PLATE_LOOKUP_NO_CREDIT`                            |
  | `rejected`            | Outros 4xx, ou `error: true` no corpo         | Nunca                           | `404 PLATE_NOT_FOUND` se a mensagem indicar placa inexistente (formato a confirmar); senão `502 PLATE_LOOKUP_FAILED` |
  | `unavailable`         | 5xx ou tempo esgotado, depois das tentativas  | Sim, com limite                 | `502 PLATE_LOOKUP_FAILED`                               |
  | `invalid_response`    | Corpo fora do schema                          | Não                             | `502 PLATE_LOOKUP_FAILED`                               |
  | `not_configured`      | Sem `APIBRASIL_TOKEN`                         | —                               | `503 PLATE_LOOKUP_UNAVAILABLE`                          |

- **Novas tentativas:**
  - só em tempo esgotado e 5xx, nunca em 4xx;
  - recuo exponencial (1 s e 2 s, com variação aleatória) e no máximo **2 tentativas no total**;
  - o teto é pequeno porque um tempo esgotado pode ter sido cobrado do lado deles; o pior caso fica em ~31 s com o tempo-limite padrão.
- **Tempo-limite:** explícito por tentativa, `APIBRASIL_TIMEOUT_MS` entre 10.000 e 30.000 (padrão 15.000), com `AbortSignal.timeout`. O cURL de exemplo do fornecedor usa `--max-time 120`, mas a própria especificação pede de 10 s a 30 s, e a tela não pode esperar dois minutos.
- **Valores em dinheiro:**
  - `balance`, `tax` e `extra_charges.total` vêm como texto em formatos variáveis: `"154,380"`, `"497,84"`, `"0,000"` e `"0.19"`;
  - `parseApiBrasilDecimal` aceita vírgula ou ponto como separador decimal; havendo os dois, o último é o decimal ("1.234,56");
  - ele devolve o valor em **milésimos de real como inteiro**, para não decidir nada com ponto flutuante, e recusa (como `invalid_response`) o que não reconhece;
  - nunca usar `parseFloat` ou `Number` direto nesses campos.
- **Custo da consulta:** `tax` + `extra_charges.total`, quando houver. Não pedimos serviços adicionais, mas o custo é somado do mesmo jeito para o registro não mentir.
- **Privacidade e logs:**
  - o bloco `user` (nome, e-mail e celular da conta) é descartado no parse e nunca é gravado nem registrado;
  - logs só com placa, `kind`, status, custo e duração; nunca o token, o corpo bruto ou a `message` com dados pessoais;
  - o saldo (`balance`) só vai para o registro de consultas, nunca para as respostas aos membros.

**Variáveis de ambiente** (`env.ts` e `.env.example`, com valores de exemplo, nunca o token real):

| Variável                     | Padrão                                         | Regra                                                         |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------------------------- |
| `APIBRASIL_TOKEN`            | —                                              | Opcional; vazio impede a consulta em qualquer modo            |
| `APIBRASIL_ALLOW_PRODUCTION` | `true` em produção, `false` nos demais         | `true`/`false`; com `false`, o modo `production` vira homologação |
| `APIBRASIL_TIMEOUT_MS`       | `15000`                                        | De 10.000 a 30.000                                            |
| `APIBRASIL_BASE_URL`         | `https://gateway.apibrasil.io/api/v2`          | HTTPS                                                         |
| `PLATE_LOOKUP_DAILY_LIMIT`   | `100`                                          | Consultas pagas por empresa e por dia                         |
| `APIBRASIL_LOW_BALANCE`      | `10,00`                                        | Saldo em reais (vírgula ou ponto) abaixo do qual os superusuários são avisados; `0` desliga o aviso |

### Uso no domínio — `src/modules/vehicles/plate-lookup.service.ts`

- **Tabela `plate_lookups`** (por empresa, só produção):
  - placa Mercosul, data e autor;
  - `cost_millis` e `balance_millis` (inteiros);
  - `api_limit_for`;
  - resposta `data` em JSONB, **sem** `user` (a Simples não traz `documento_faturado` nem `historicoRouboFurto`).
- **Cache:**
  - antes de chamar a API em produção, procura a última consulta da mesma placa na empresa;
  - nova consulta só pelo botão **Atualizar dados**, e no máximo uma por placa a cada 24 h.
- **Limite diário** de consultas pagas por empresa (`PLATE_LOOKUP_DAILY_LIMIT`), contado em `plate_lookups`, com `429 PLATE_LOOKUP_LIMIT`.
- **Corrida:** duas pessoas digitando a mesma placa ao mesmo tempo não podem pagar duas vezes. Um bloqueio por `(organizationId, placa)` em memória junta as chamadas simultâneas (o backend roda numa instância só; com várias, vira um advisory lock, que exige `$queryRaw`, então ficaria para outro plano).
- **Conversão para o veículo:**
  - `marca.fabricante` → marca, `marca.modelo` → modelo, `cor` → cor (em maiúsculas: "Cinza" vira "CINZA", igual à Completa) e `chassi` → chassi;
  - país de fabricação deduzido do chassi (`countryFromVin`);
  - o chassi só é aproveitado se passar na regra do VIN (17 caracteres, sem I, O e Q). O exemplo do catálogo traz `9BWKB05Z47410137`, com **16** caracteres: fora da regra, o campo fica vazio para a pessoa conferir no documento;
  - ano no formato `ano.fabricacao/ano.modelo`, só se os dois forem anos válidos e respeitarem a regra entre eles;
  - `tipo`, `estado.municipio` e `estado.uf` não vão para o veículo (ficam só em `plate_lookups`);
  - a placa digitada é a gravada em `plate`; a `placa` da resposta é ignorada: em homologação ela nem é a placa consultada, e na real veio na forma antiga (`JCJ1881`) para um carro com placa Mercosul;
  - campos nulos ficam vazios no formulário.
- **Rota:** `POST /vehicles/plate-lookup` `{ plate, refresh? }`, que devolve os campos do formulário e `source` (`cache`, `api` ou `homolog`), sem custo nem saldo. Qualquer membro pode consultar. Com o modo `disabled`, responde `409 PLATE_LOOKUP_DISABLED`; a tela já não chama, porque lê o modo nas configurações.
- **Saldo esgotado (402):** registra em log no nível `warn` e responde com a mensagem "Consulta de placa indisponível: créditos esgotados. Preencha os dados manualmente."

### Aviso aos superusuários: saldo baixo e créditos esgotados

Os créditos da APIBrasil são da conta do sistema, então quem recarrega é o superusuário. Há dois avisos por e-mail para todos os superusuários ativos, cada um enviado uma vez até o saldo voltar:

| `kind`              | Abre quando                                                                                          | Encerra quando                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `credits_low`       | Uma consulta paga bem-sucedida devolve `balance` abaixo de `APIBRASIL_LOW_BALANCE` (R$ 10,00, cerca de 500 consultas a R$ 0,02) | Uma consulta paga bem-sucedida devolve `balance` igual ou acima do limite (houve recarga) |
| `credits_exhausted` | O primeiro HTTP 402                                                                                  | A primeira consulta paga bem-sucedida depois dele                    |

- **Saldo baixo (usuário, 20/12/2026):**
  - o saldo é lido de `balance` com o `parseApiBrasilDecimal` (milésimos de real), e o limite, de `APIBRASIL_LOW_BALANCE`, com o mesmo conversor, na inicialização. Saldo que não converte não abre nem encerra o aviso;
  - só a resposta paga conta: o cache não chama a API e não lê saldo, e a homologação fica de fora (ver abaixo);
  - os dois avisos são independentes: com o saldo baixo já avisado, o 402 ainda envia o de esgotados. Uma recarga encerra os dois na mesma consulta;
  - o saldo oscilando em volta do limite (recarga pequena seguida de consumo) pode reabrir o aviso; isso é aceito, porque cada reabertura exige uma recarga.

- **Registro do alerta:** tabela `external_service_alerts`, com `service` (`apibrasil`), `kind` (`credits_low` ou `credits_exhausted`), `opened_at`, `notified_at` e `resolved_at`, mais um único parcial `(service, kind) where resolved_at is null`. O saldo do momento não é gravado no alerta: ele já está em `plate_lookups.balance_millis`.
  - Abrir o alerta é um `create`. Se der violação de único (`isUniqueViolation`), outra requisição já abriu o alerta e nada é enviado. Isso resolve a corrida entre vários 402 simultâneos sem `runSerializable`.
  - O alerta é do sistema, não de uma empresa: não tem `organization_id` nem autoria.
- **Envio:**
  - **depois do commit**, fora de transação, como os outros e-mails do projeto;
  - destinatários de `SuperuserRepository.listActiveSuperusers()`, ou seja, papel `superuser`, e-mail confirmado e sem `deleted_at`;
  - um e-mail por destinatário, sem expor os outros endereços, por dois métodos novos, `SuperuserEmailsService.plateLookupCreditsLow` e `plateLookupCreditsExhausted`, com os templates em `emails/superuser-email.templates.ts`;
  - grava `notified_at` depois do envio.
  - Se o SMTP falhar, o alerta fica aberto sem `notified_at`, e o próximo evento do mesmo tipo (consulta paga com saldo baixo, ou 402) tenta enviar de novo, no máximo uma vez por hora.
- **Conteúdo do e-mail de saldo baixo:**
  - assunto "Créditos da consulta de placa acabando";
  - o saldo informado pela API e o limite configurado ("Saldo de R$ 9,98, abaixo de R$ 10,00"), mais quantas consultas ele ainda cobre, pelo custo da última (`tax`);
  - aviso de que, sem recarga, o cadastro de veículos passa a ser manual;
  - link para o painel da APIBrasil (`https://app.apibrasil.io`).
- **Conteúdo do e-mail de créditos esgotados:**
  - assunto "Créditos da consulta de placa esgotados";
  - data e hora do primeiro 402;
  - aviso de que o cadastro de veículos continua manual até a recarga;
  - o mesmo link.
- Nos dois: sem token, placa, empresa ou dados de cliente. O saldo só aparece no de saldo baixo, porque é da conta do sistema e vai só para os superusuários.
- **Encerramento:** grava `resolved_at` conforme a tabela acima. Um novo saldo baixo ou esgotamento depois disso abre um alerta novo e avisa de novo. A volta dos créditos não gera e-mail.
- **Homologação** nunca abre nem encerra alerta, para os testes não mandarem e-mail. A resposta de homologação traz o saldo real da conta, mas ele é ignorado.
- Dependência entre módulos: o módulo de veículos importa um provider pequeno do módulo de superusuário (`SuperuserNotificationsService`, com a lista de destinatários e o envio), em vez de acessar o repositório dele diretamente.

## Permissões

- Qualquer membro busca, cadastra e edita veículos e OS, muda a situação da OS e lê as configurações.
- Só `owner` e `admin` excluem veículos e OS e editam as configurações. Membros veem a aba sem editar.
- A empresa vem sempre da sessão validada (`requireActiveOrganization`), em todas as rotas e em todas as tabelas filhas: toda FK recebida (`vehicleId`, `customerId`, `statusId`, `categoryId`, `externalSystemId`, `presetId`) é conferida contra a empresa antes de gravar.
- `Cache-Control: private, no-store` nas rotas com dados de cliente.

## API

| Método e rota                                         | Ação                                                                                            |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /vehicles?search=&customerId=&page=`             | Busca por placa (nos dois formatos, por `mercosul_plate`), marca, modelo e chassi; `customerId` filtra os veículos das OS desse cliente |
| `GET /vehicles/by-plate/:plate`                       | Atalho da Nova OS: veículo, cliente e KM da última OS, ou 404                                   |
| `POST /vehicles/plate-lookup`                         | Dados da placa pela APIBrasil, conforme o modo da empresa                                       |
| `GET /vehicles/:id`                                   | Detalhe com o cliente e o KM da última OS                                                       |
| `GET /vehicles/:id/service-orders?page=`              | Histórico de OS do veículo, do maior Nº de OS para o menor                                      |
| `POST`/`PATCH`/`DELETE /vehicles/:id`                 | Cria, edita e exclui logicamente (excluir só sem OS aberta: `409 VEHICLE_HAS_OPEN_ORDER`)       |
| `GET /service-orders?stage=&statusId=&type=&enteredFrom=&enteredTo=&search=&sort=&order=&page=` | Pesquisa. `stage` = `open`, `delivered`, `canceled` ou `all` (padrão); `statusId` e `type` filtram; período pela data de entrada; busca por número da OS, placa (nos dois formatos), cliente, número externo e Prisma; `sort` = `number`, `entered` ou `closed`, com `order` = `asc` ou `desc`; **padrão: `number` decrescente** (a OS mais recente primeiro) |
| `GET /service-orders/yard`                            | Pátio: todas as OS em aberto, sem paginação (limite de 500), só com os campos dos cartões (Prisma, número, placa, marca e modelo, cliente, tipo, situação, entrada) |
| `GET /service-orders/prisma-numbers/available`        | Os 10 menores números de Prisma livres, para sugestão                                           |
| `GET /service-orders/:id`                             | Detalhe pelo número interno (`:id` inteiro), com veículo, cliente, situação, sistema externo e as três listas de itens |
| `POST /service-orders`                                | Cria (veículo, cliente, tipo, Prisma, KM, sistema e número externos, entrada e relato), na situação de entrada, e devolve o número |
| `PATCH /service-orders/:id`                           | Edita os dados e substitui as listas de itens                                                   |
| `PATCH /service-orders/:id/status`                    | `{ statusId, closedAt? }`: muda a situação, com as regras de etapa                              |
| `DELETE /service-orders/:id`                          | Exclusão lógica (só `owner`/`admin`)                                                            |
| `GET /service-orders/daily-summary`                   | Entradas e saídas (entregas) de hoje, para a sidebar                                            |
| `GET`/`PATCH /service-order-settings`                 | Sistema externo padrão e modo da consulta de placa (com `tokenConfigured` e `productionAllowed` na leitura) |
| `GET /service-order-settings/external-systems`        | Sistemas externos ativos (`?archived=true` inclui os arquivados)                                |
| `POST /service-order-settings/external-systems`       | Cadastra um sistema (o **Cadastrar novo** do menu); `{ name, makeDefault? }`                     |
| `PATCH`/`DELETE /service-order-settings/external-systems/:id` | Renomeia; remove ou arquiva, se estiver em uso                                          |
| `GET`/`PUT /service-order-settings/execute-presets`   | Pacotes de itens, com os itens                                                                  |
| `GET`/`PUT /service-order-settings/statuses`          | Situações                                                                                       |
| `GET`/`PUT /service-order-settings/item-categories`   | Categorias de itens (as duas listas)                                                            |
| `GET`/`PUT /service-order-settings/controls`          | Controles                                                                                       |
| `GET`/`PUT /service-order-settings/review-checklist`  | Checklist de revisão                                                                            |

- "Hoje" é calculado no fuso `America/Sao_Paulo`. A sidebar ainda não tem fuso por empresa, então ele fica numa constante do backend.
- Erros com `code`:
  - veículos e OS: `VEHICLE_PLATE_TAKEN`, `VEHICLE_NOT_FOUND`, `VEHICLE_HAS_OPEN_ORDER`, `SERVICE_ORDER_NOT_FOUND`, `SERVICE_ORDER_PRISMA_TAKEN`, `SERVICE_ORDER_EXTERNAL_NUMBER_TAKEN`, `ITEM_CATEGORY_INVALID`, `STATUS_INVALID` e `CUSTOMER_NOT_FOUND`;
  - configurações: `STATUS_IN_USE`, `STATUS_PROTECTED`, `CATEGORY_PROTECTED`, `CATEGORY_IN_PRESET` e `SETTING_NAME_TAKEN`;
  - consulta de placa: `PLATE_NOT_FOUND`, `PLATE_LOOKUP_DISABLED`, `PLATE_LOOKUP_FAILED`, `PLATE_LOOKUP_NO_CREDIT`, `PLATE_LOOKUP_UNAVAILABLE` e `PLATE_LOOKUP_LIMIT`.

## Interface (pensada do zero)

### Navegação

- Sidebar: **Ordens de Serviço** (ícone `ClipboardList`), logo depois de Início, e **Veículos** (ícone `Car`), depois de Clientes.
- **Ordens de Serviço** tem as abas do cabeçalho (`header-tabs-config.ts`, variante `underline`) **Pátio** (`/ordens-de-servico`) e **Pesquisa** (`/ordens-de-servico/pesquisa`).
- Os indicadores **Entradas hoje** e **Saídas hoje** da sidebar passam a ler `daily-summary`, com o React Query invalidado ao criar uma OS ou mudar a situação. Isso resolve o TODO de `sidebar-daily-indicators.tsx`. Clicar num indicador abre a lista filtrada.
- Configurações ganham a aba **Ordens de serviço** (`/configuracoes/ordens-de-servico`) em `header-tabs-config.ts`, depois de Geral e Taxas.

### Componentes comuns de exibição

- **`VehiclePlateBadge`** — a placa desenhada **como no PDF** (`vehicle-plate.tsx.txt` do PDF antigo), em HTML e CSS:
  - **Mercosul:** faixa azul no topo com "PLACA" e a bandeira do Brasil, corpo branco, borda preta e texto em negrito;
  - **antiga:** faixa cinza com dois parafusos e "PLACA", corpo cinza (`#C8D1D4`), borda preta;
  - texto com espaço depois do 3º caractere (`formatVehiclePlate`: "JCJ 1I81"), em fonte monoespaçada de largura fixa;
  - as cores e proporções ficam em constantes de `features/vehicles/utils/plate.ts`, compartilhadas com o PDF do plano 15, para os dois não divergirem;
  - tamanhos `sm` (linhas de tabela, cerca de 20 px de altura), `md` (cartões) e `lg` (cabeçalho do detalhe);
  - `aria-label` com a placa por extenso e o formato ("Placa Mercosul JCJ1I81").
- **`ServiceOrderStatusBadge`** — selo na cor da situação, com o texto em preto ou branco pela luminância da cor (a mesma conta de `getServiceOrderStatusColors` do antigo), cinza `#64748B` quando a cor é inválida.
- **`ServiceOrderCardContent`** — peças reaproveitadas pelos layouts: Prisma, número da OS, placa, marca e modelo, cliente, tipo, situação e tempo no pátio ("há 3 dias", com o tom mudando a partir de 3 e de 7 dias).

### Seletor de situação — `ServiceOrderStatusDialog`

Baseado no `ServiceOrderPhaseDialog` do frontend antigo, adaptado às regras deste plano:

- Botão **Mudar situação** (ícone `ArrowLeftRight`), que abre um diálogo com a descrição "Selecione a nova situação da OS 0042. A alteração é aplicada na hora.".
- Uma lista de botões, um por situação, **na ordem configurada**. Cada botão tem:
  - à esquerda, um quadrado com a posição da situação, pintado com a cor dela (texto pela luminância);
  - o nome da situação;
  - na atual, borda de destaque, `aria-current="step"` e "Atual" à direita.
- Clicar numa situação aplica na hora, com toast ("Situação da OS 0042 alterada para AGUARDANDO PEÇA"), e fecha o diálogo. Exceções, que pedem confirmação antes:
  - a de **entrega** abre um `ConfirmDialog` `info` com a data e hora de saída, editável;
  - a de **cancelamento** pede confirmação `warning`;
  - voltar a uma situação aberta com o Prisma ocupado mostra o erro com o link para a OS que o usa.
- Durante a gravação, os botões ficam desativados. Em erro, toast e o diálogo continua aberto.
- Usado no detalhe da OS, nos cartões de todos os layouts do pátio (menu do cartão) e na coluna de ações da pesquisa.

### Pátio — `/ordens-de-servico`

O pátio mostra o que está na oficina agora: só as OS **em aberto** (`GET /service-orders/yard`), sem paginação. Busca rápida (placa, número da OS, Prisma, cliente) e chips das situações filtram na própria tela, sem nova consulta, com estado na URL (`?situacao=&busca=`).

**Escolha do layout (temporária).** O usuário escolhe o layout definitivo depois de usar os cinco. Até lá:

- um seletor **Layout** no cabeçalho do `SectionCard` (menu com o nome e um ícone de cada) troca entre eles, com `?layout=` na URL e a última escolha guardada no navegador por usuário;
- os cinco usam os mesmos dados, o mesmo `ServiceOrderStatusDialog` e as mesmas peças de `ServiceOrderCardContent`; só a organização e o estilo mudam;
- cada um fica em `features/service-orders/components/yard/<nome>-yard.tsx`, para o descarte ser só apagar arquivos;
- depois da escolha, os outros quatro e o seletor saem (tarefa própria abaixo).

| Layout | Organização | Estilo | Bom para |
| ------ | ----------- | ------ | -------- |
| **1. Cartões por Prisma** (`prisma-cards`) | Grade de cartões ordenada pelo Prisma | Cartões médios: Prisma grande à esquerda (como no PDF), OS acima da placa `md`, marca e modelo, cliente, selos de tipo e situação, tempo no pátio | Visão geral no desktop e no celular |
| **2. Quadro por situação** (`status-board`) | Colunas por situação, na ordem configurada, com contagem no topo; rolagem horizontal | Kanban: cartões compactos (Prisma, placa `sm`, modelo, tempo), faixa da cor da situação no topo da coluna. Mudar de situação pelo menu do cartão, sem arrastar entre colunas (evita mudar situação por engano) | Acompanhar o fluxo do trabalho |
| **3. Mapa de Prismas** (`prisma-map`) | Grade fixa de vagas numeradas de 1 até o maior Prisma em uso (mínimo 20), como as placas penduradas na oficina | Vaga ocupada: número grande, placa `sm` e borda/fundo na cor da situação. Vaga livre: tracejada e esmaecida, com o atalho **Nova OS com este Prisma** | Saber de relance quais Prismas estão livres e onde está cada carro |
| **4. Lista agrupada por situação** (`status-list`) | Linhas densas agrupadas sob cabeçalhos de situação (cor, nome, contagem), recolhíveis | Uma linha por OS: Prisma, OS, placa `sm`, marca e modelo, cliente, tipo, tempo no pátio e ações | Muitas OS abertas; monitor ou TV da oficina |
| **5. Por tempo no pátio** (`dwell-time`) | Faixas "Entraram hoje", "1 a 2 dias", "3 a 7 dias" e "Mais de 7 dias", da mais antiga para a mais nova | Cartões médios; as faixas de 3 a 7 e de mais de 7 dias com cabeçalho em tom de alerta (âmbar e vermelho) | Achar o que está parado há muito tempo |

- **Comum aos cinco:** clicar no cartão ou na linha abre o detalhe; o menu de cada OS tem **Mudar situação** e **Imprimir** (plano 15). Botão **Nova OS** no cabeçalho e estado vazio com o mesmo atalho.
- **Celular:** o quadro (2) rola na horizontal com uma coluna por tela; o mapa (3) reduz as vagas a 4 por linha; os demais viram uma coluna.
- **Movimento:** troca de layout e filtros com a mesma transição de opacidade do modal de clientes (`animate-in fade-in-0`, com `motion-reduce`).

### Pesquisa — `/ordens-de-servico/pesquisa`

Tabela convencional (`DataTable`) com todas as OS, para achar qualquer uma, aberta ou não.

- **Filtros na URL:** etapa (**Em aberto · Entregues · Canceladas · Todas**, padrão Todas), situação (menu com as cores), tipo, período de entrada e busca (número da OS, placa nos dois formatos, cliente, número externo e Prisma), com `?etapa=&situacao=&tipo=&de=&ate=&busca=&pagina=`. A busca dispara pela lupa ou pelo Enter, como em Clientes.
- **Colunas:** OS ("0042"), Prisma, número externo com o rótulo do sistema, **placa desenhada (`VehiclePlateBadge` `sm`)**, marca e modelo, cliente, tipo, situação (selo), entrada e saída. **Ordenação padrão: Nº da OS, do maior (mais recente) para o menor** (usuário, 20/12/2026). Clicar no cabeçalho de OS, entrada ou saída inverte ou troca a ordenação, que fica na URL (`?ordem=`); sem ela, volta ao padrão.
- **Ações por linha:** abrir, **Mudar situação** (`ServiceOrderStatusDialog`) e imprimir.
- Paginação no servidor (`GET /service-orders`), estado vazio e erro como nas outras tabelas.

### Nova OS — `/ordens-de-servico/nova`

Página única em três blocos, pensada para o balcão e usável no celular:

1. **Veículo.** Campo de placa com máscara, que aceita os dois formatos. Ao completar 7 caracteres, a tela consulta `by-plate`.
   - Encontrou: mostra um cartão com marca e modelo, o cliente e o KM da última OS, e o link "Editar veículo".
   - Não encontrou: abre ali mesmo os campos do veículo. Com a consulta de placa ativa (`homolog` ou `production`), chama `plate-lookup` e mostra "Consultando placa…", e o formulário continua editável durante a espera. Os campos chegam preenchidos com o aviso "Dados da consulta — confira" (em homologação: "Dados fictícios de homologação"). O corta-corrente é sempre manual.
2. **Entrada.**
   - Tipo em botões segmentados: Normal, Rápida e Revisão, com uma linha explicando o efeito no PDF.
   - KM: avisa, sem bloquear, quando o valor é menor que o último KM do veículo.
   - Prisma: campo numérico com os números livres sugeridos em chips clicáveis.
   - **Sistema externo:** menu com os sistemas ativos, já no padrão, e o campo do número ao lado. O rótulo do número acompanha o sistema ("OS SINOS"). Sem sistema cadastrado, os dois campos somem. Novos sistemas só são cadastrados nas configurações.
   - Data e hora de entrada (padrão: agora).
   - **Cliente da OS:** vem preenchido com o cliente da última OS do veículo e pode ser trocado; para veículo novo, começa vazio.
     - O seletor é um combobox com busca na API de clientes e a opção **Cadastrar cliente**, que abre o `CustomerDialog` existente (carregado sob demanda) e volta com o cliente selecionado.
3. **Relato do cliente.** Lista editável (ver "Editor de itens") já com uma linha vazia em foco.

Ao salvar: toast com o número gerado ("OS 0042 criada") e redirecionamento ao detalhe (`/ordens-de-servico/42`). Prisma ou número externo ocupado aparece como erro no campo, com o link para a OS que o usa.

### Detalhe da OS — `/ordens-de-servico/[id]`

- `PageHeader` com "OS 0042" no título, o Prisma em destaque, a placa (`VehiclePlateBadge` `lg`), marca e modelo e o selo da situação.
- Ações:
  - **Imprimir** (plano 15);
  - **Mudar situação** (`ServiceOrderStatusDialog`, ver acima);
  - menu com **Excluir** (`destructive`, só para `owner`/`admin`).
- Layout em duas colunas no desktop e uma no celular:
  - **Principal:** os `SectionCard` **Relato do cliente**, **A orçar** e **Executar**, cada um com o editor de itens;
  - **Lateral:** **Identificação** (veículo, cliente, KM, número externo, entrada e saída, com o botão Editar, que abre um modal com esses campos) e **Observações internas**.
- Edição: as três listas compartilham um único formulário (React Hook Form + `useFieldArray`). Uma barra fixa **Salvar alterações / Descartar** aparece quando há alterações, e um `ConfirmDialog` `warning` avisa ao sair com alterações não salvas.
- `EntityTimestamps` no fim da coluna lateral.
- OS entregue ou cancelada: as listas continuam editáveis, mas com um aviso discreto ("OS entregue em 18/12, 17h40"), porque a oficina costuma acertar o executar depois da saída.

### Editor de itens (componente de domínio)

`features/service-orders/components/service-order-items-editor.tsx`, usado nas três listas:

- linhas numeradas como no PDF (1, 2…); a numeração acompanha a ordem e é refeita ao mover ou remover;
- descrição em `Textarea` de uma linha que cresce, exibida em maiúsculas;
- seletor de categoria obrigatório (relato e executar), com as categorias não arquivadas na ordem configurada. Cada opção mostra uma prévia das colunas desabilitadas (`V S` ou `E Ped Sep Sis`, com as desabilitadas riscadas);
- alça para arrastar, com o `SortableList` (ver "Listas arrastáveis"), mesmo padrão das taxas;
- Enter na última linha cria outra, com a categoria da linha anterior; Backspace numa linha vazia a remove;
- **"Mover para executar"** num item de *A orçar*: cria o item em Executar com a mesma descrição e pede a categoria;
- **Adicionar pacote** (só no Executar): menu com os pacotes configurados; cada opção mostra quantos itens tem e, ao passar o mouse, a lista. Os itens entram no fim da lista, com a numeração continuada, e podem ser editados ou removidos um a um como qualquer item.

### Veículos — `/veiculos`

- `DataTable` com busca na URL (placa, marca, modelo e chassi) e as colunas placa (`VehiclePlateBadge` `sm`), marca e modelo, ano, cor, cliente da última OS, última entrada e as ações.
- O modal do cliente (plano 11) ganha a lista **Veículos** (`GET /vehicles?customerId=`), com o link para cada um.
- O modal do veículo (`?veiculo=<id>`, carregado sob demanda) tem as abas:
  - **Dados:** formulário, o botão **Atualizar dados** (consulta de placa com `refresh`, só com a consulta ativa) e `EntityTimestamps`;
  - **Ordens de serviço:** histórico com entrada, saída, KM, tipo, situação e link para cada OS.
- Os mesmos componentes de formulário servem à Nova OS.

### Configurações — `/configuracoes/ordens-de-servico`

`PageHeader` da área de configurações e, abaixo, sete `SectionCard`, cada um com o próprio botão **Salvar** e aviso de alterações não salvas ao sair. Membros sem permissão veem tudo em modo leitura, com o aviso `info` do `ConfirmDialog` ao tentar editar, e sem as alças de arrastar.

#### Listas arrastáveis — `SortableList`

Todas as listas ordenadas (sistemas externos, situações, as duas sublistas de categorias, pacotes e os itens de cada pacote, as duas sublistas de controles, o checklist e o editor de itens da OS) usam o mesmo componente, extraído da lista de grupos das taxas (`app/(private)/configuracoes/taxas/_components/sortable-brand-list.tsx`) para `components/ui/sortable-list.tsx`. O comportamento é o de lá:

- arraste só pela alça (`GripVertical` num `IconButton` com o rótulo "Arrastar <nome>"), com distância mínima de 6 px para não confundir com clique;
- transição de 200 ms com `cubic-bezier(0.25, 1, 0.5, 1)` nos vizinhos e na soltura;
- `DragOverlay` num portal (fora dos modais), com sombra que some durante a soltura (`is-dropping`) e cópia inerte da linha;
- o lugar de origem fica com contorno tracejado e o conteúdo a 15% de opacidade;
- anel de destaque (`animate-drop-ring`) na linha recém-solta;
- cursor de arrastar no documento inteiro durante o arraste (`data-dragging-group`);
- anúncios em português para leitores de tela e `motion-reduce` respeitado;
- a nova ordem só vale ao salvar, com o aviso "Ordem alterada. Salve para confirmar.".

O componente recebe os itens, a função que desenha a linha (a mesma usada no overlay), o rótulo da lista e `onReorder(ids)`. A lista das taxas passa a usá-lo, sem mudança visível. Novo em relação às taxas: o `KeyboardSensor` do dnd-kit (espaço para pegar, setas para mover), porque o editor de itens da OS é usado no balcão com o teclado; as taxas ganham o mesmo.

1. **Sistemas externos**
   - **Sistema padrão:** menu com os sistemas ativos, a opção "Nenhum" e, no fim, **Cadastrar novo…**. Ela abre um diálogo pequeno com o nome e já seleciona o sistema criado como padrão.
   - Prévia "Aparece como: OS SINOS".
   - Abaixo do menu, a lista arrastável dos sistemas (ordem no menu), com renomear e remover. Remover um sistema em uso avisa que ele será arquivado.
2. **Consulta de placa (APIBrasil)**
   - Botões segmentados **Desativada · Homologação · Produção**, cada um com uma linha de explicação (sem custo e manual; sem custo e com dados fictícios; R$ 0,02 por placa nova, com cache e limite de N por dia).
   - Avisos conforme o servidor: token ausente (opções desabilitadas) ou produção bloqueada neste ambiente.
   - Mudar para **Produção** pede confirmação `warning`.
3. **Situações**
   - Lista arrastável. Cada linha tem a cor (seletor com uma paleta de 12 cores e campo hex), o nome e o selo da etapa nas protegidas ("Entrada", "Entrega", "Cancelamento"), com cadeado e sem botão de remover.
   - **Adicionar situação** cria uma situação intermediária.
   - Remover uma situação em uso mostra quantas OS a usam e recusa.
   - Prévia ao vivo do selo, como aparece no pátio.
4. **Categorias de itens**
   - Duas sublistas, **Relato do cliente** e **Executar**, arrastáveis.
   - Cada linha tem o nome e as células desenhadas como no PDF (V, S ou E, Ped, Sep, Sis). Clicar numa célula deixa ela cinza, como sairá impressa.
   - As protegidas mostram um cadeado e não podem ser removidas. Remover uma categoria em uso avisa que ela será arquivada.
5. **Pacotes de itens**
   - Lista arrastável de pacotes (nome e quantidade de itens). Cada pacote abre um editor com os itens, também arrastáveis: o mesmo `ServiceOrderItemsEditor` da OS, no modo Executar, com categoria e descrição.
   - **Adicionar pacote** e remover com `ConfirmDialog` `destructive`, que avisa que as OS já criadas não mudam.
6. **Controles** — editáveis por completo:
   - duas sublistas arrastáveis, **Depois do relato** e **Depois do executar**; a ordem é a da esquerda para a direita no PDF;
   - cada linha tem o rótulo (editável na própria linha), o tipo (**Marcação** ou **Data**) e o menu com **Mover para depois do executar** (ou do relato) e **Remover**. Não há arrastar entre as sublistas: a troca de grupo é pelo menu, que põe o controle no fim da outra;
   - **Adicionar controle** em cada sublista, com uma linha nova já em foco;
   - remover pede confirmação `warning` (a mudança vale para todas as impressões, inclusive de OS antigas);
   - prévia ao vivo das caixas como saem no PDF, abaixo de cada sublista.
7. **Checklist de revisão** — editável por completo:
   - lista arrastável numerada R1, R2…; a numeração acompanha a ordem durante o arraste;
   - cada linha tem o rótulo (editável na própria linha), a ênfase (**Normal**, **Destaque** ou **Verificado no escritório**, já com o estilo aplicado no rótulo) e o resultado (**OK / NÃO OK / NÃO POSSUI**, **Em branco** ou **Pergunta**; esta abre o campo do texto da pergunta, obrigatório);
   - **Adicionar item** no fim, com a linha nova em foco; **Remover** no menu da linha, com confirmação `warning`;
   - **Restaurar padrão** recoloca os 32 itens iniciais, com confirmação `warning` (só aplica ao salvar);
   - aviso de que o checklist só sai nas OS de revisão e de que reimprimir uma OS antiga usa o checklist atual.

## Tarefas

### Backend

- [ ] `prisma/schema/service-orders.prisma`: `Vehicle`, `ServiceOrder` (`@@id([organizationId, id])`), `ServiceOrderItem` (FK composta), `OrganizationSequence` e `PlateLookup`, com enums, relações com `Organization` e `Customer`, únicos parciais e comentários `///` com as CHECK.
- [ ] `prisma/schema/service-order-settings.prisma`: `ServiceOrderSettings`, `ExternalSystem`, `ServiceOrderStatus`, `ServiceOrderItemCategory`, `ServiceOrderExecutePreset`, `ServiceOrderExecutePresetItem`, `ServiceOrderControl` e `ReviewChecklistItem`.
- [ ] Numeração interna: `nextSequence(tx, organizationId, 'service_order')` em `src/shared/database/sequences.ts`, com `upsert` e `increment` dentro da transação da criação. Registrar no `backend-nestjs/AGENTS.md` a exceção à regra de IDs (`service_orders` com chave `(organization_id, id)` inteira).
- [ ] `ExternalServiceAlert` no arquivo do domínio correspondente (sistema, fora de empresa).
- [ ] Migração com `db:generate`, acrescentando à mão as CHECK.
- [ ] Validação e normalização de placa em `src/shared/validation/plate.ts` (`toMercosulPlate`), com os mesmos casos de teste no frontend.
- [ ] Módulo `src/modules/service-order-settings/`:
  - configurações gerais;
  - sistemas externos (cadastro, renomear, arquivar e sistema padrão);
  - as listas (situações, categorias, pacotes, controles e checklist) com o `PUT` de substituição em `runSerializable`;
  - regras de proteção, arquivamento, situação em uso e categoria em pacote.
- [ ] Seed `service-order-defaults.data.ts` com os valores do projeto antigo, `ensureServiceOrderDefaults` no `pnpm db:seed` e na criação de empresa (hook `after` e área do superusuário).
- [ ] Módulo `src/modules/vehicles/` (controller, service, repository, DTOs e mapper), com o filtro de busca numa função pura, como em fornecedores.
- [ ] Cliente `src/shared/apibrasil/`:
  - `ApiBrasilClient` com transporte, relógio e espera injetáveis;
  - schemas Zod do corpo e da resposta (envelope estrito e `data` tolerante);
  - `ApiBrasilError` com `kind`, `status` e `message`;
  - `parseApiBrasilDecimal`;
  - variáveis `APIBRASIL_*` e `PLATE_LOOKUP_DAILY_LIMIT` em `env.ts` e `.env.example`.
- [ ] Testes do cliente (transporte simulado; **nenhum teste chama a rede**):
  - HTTP 200 com `error: true` vira erro;
  - 402 é terminal e sem nova tentativa;
  - 400, 401 e 404 sem nova tentativa;
  - 5xx e tempo esgotado repetidos com recuo até o teto;
  - resposta fora do schema;
  - `user` descartado;
  - `homolog` enviado conforme o parâmetro;
  - conversor com `"154,380"`, `"497,84"`, `"0,000"`, `"0.19"`, `"1.234,56"` e entradas inválidas.
- [ ] Fixtures em `test/fixtures/apibrasil/`: a resposta de homologação da Agregados Simples do catálogo e a real `consultas-placa/JCJ1I81-simples.json`, sem o bloco `user`. As da Completa não servem. Uma resposta de erro (placa inexistente) entra quando for obtida. Testes de `countryFromVin` com os chassis das três respostas reais.
- [ ] `PlateLookupService`, tabela `plate_lookups`, rota `POST /vehicles/plate-lookup`, modo por empresa e `APIBRASIL_ALLOW_PRODUCTION`, cache, limite diário e bloqueio de chamadas simultâneas.
  - Testes unitários: os três modos e a produção bloqueada.
  - e2e: permissões, isolamento do cache entre empresas, `PLATE_LOOKUP_DISABLED` e 503 sem token e sem créditos.
  - Integração: contagem do limite e nenhuma linha gravada em homologação.
- [ ] Avisos de saldo baixo e de créditos esgotados:
  - tabela `external_service_alerts`, com o único parcial;
  - `SuperuserNotificationsService` e os dois templates de e-mail;
  - variável `APIBRASIL_LOW_BALANCE` em `env.ts` e `.env.example`;
  - saldo baixo aberto pela consulta paga com `balance` abaixo do limite e encerrado pela que vier igual ou acima;
  - esgotados aberto no 402 e encerrado na próxima consulta paga bem-sucedida;
  - envio depois do commit e nova tentativa de hora em hora;
  - testes unitários: um único e-mail por aviso em várias consultas seguidas, os dois avisos independentes, a recarga encerrando os dois, saldo exatamente no limite (não avisa), limite `0` desligando, saldo que não converte, cache e homologação sem aviso, novo envio depois de falha no SMTP;
  - teste de integração: único parcial em corrida.
- [ ] Teste manual único em homologação (empresa com o modo `homolog`), registrando aqui a mensagem e o formato reais; depois, em produção, uma placa inexistente (R$ 0,02) para conhecer a resposta de erro.
- [ ] Módulo `src/modules/service-orders/`:
  - OS, itens e mudança de situação com as regras de etapa;
  - números de Prisma livres, resumo do dia, a rota do pátio (`yard`) e os filtros da pesquisa (tipo, período e ordenação);
  - número interno pelo contador, na mesma transação da criação;
  - sistema externo padrão na criação e conferência de que o sistema escolhido está ativo;
  - conferência de FKs da mesma empresa;
  - tradução dos únicos por `isUniqueViolation`.
- [ ] Testes:
  - unitários de DTOs, placa, filtros de busca, etapas da situação e repositórios (`createPrismaMock`);
  - e2e: permissões (membro lê e não edita configurações), isolamento entre empresas (inclusive `statusId`, `categoryId` e `customerId` de outra empresa), 404 e 409;
  - integração: CHECK, Prisma único só entre as abertas, voltar a uma situação aberta com o Prisma ocupado, número externo único por sistema, uma situação por etapa protegida, o `PUT` concorrente das listas, o seed idempotente e a numeração interna (20 criações simultâneas na mesma empresa geram 1 a 20 sem repetir; uma criação que falha não consome número; empresas diferentes têm sequências independentes).
- [ ] `pnpm openapi:export` e `openapi.json` versionado.

### Frontend

- [ ] `components/ui/sortable-list.tsx`, extraído de `sortable-brand-list.tsx` com o mesmo comportamento e o `KeyboardSensor`; a lista das taxas passa a usá-lo (conferir no navegador que nada muda nela).
- [ ] `features/service-order-settings/`: schemas com `apiContract`, services, hooks (cache por usuário e empresa, invalidados ao salvar) e os componentes `ExternalSystemsSettings` (com `ExternalSystemSelect` e o diálogo **Cadastrar novo**), `PlateLookupSettings`, `StatusesEditor` (com `ColorPicker`), `ItemCategoriesEditor` (com `DisabledCellsToggle`), `ExecutePresetsEditor`, `ControlsEditor` (incluir, editar, remover, reordenar e trocar de grupo) e `ReviewChecklistEditor` (incluir, editar, remover, reordenar e restaurar o padrão), todos com o `SortableList`.
- [ ] Aba `/configuracoes/ordens-de-servico` em `header-tabs-config.ts`, com `requireSession()` e `requireActiveOrganization()`.
- [ ] `features/vehicles/`: schemas, services, hooks, `VehicleForm`, `VehicleDialog` (lazy), `VehiclePlateBadge` (desenho do PDF, três tamanhos), `VehiclePlateInput` e `utils/plate.ts` (com as cores e proporções compartilhadas com o PDF).
- [ ] `features/service-orders/`: schemas, services, hooks, `ServiceOrderItemsEditor` (com **Adicionar pacote**), `ServiceOrderCard`, `ServiceOrderTypeBadge`, `ServiceOrderStatusBadge`, `ServiceOrderStatusDialog` (base no seletor antigo), `ServiceOrderCardContent`, `PrismaNumberInput`, `formatServiceOrderNumber` e o seletor de cliente (`CustomerCombobox`, que pode ir para `features/customers/`).
- [ ] Rotas `(private)/ordens-de-servico` (pátio, `pesquisa`, `nova` e `[id]`), com as abas Pátio e Pesquisa, e `(private)/veiculos`.
- [ ] Os cinco layouts do pátio em `features/service-orders/components/yard/` e o seletor temporário **Layout**.
- [ ] Depois da escolha do usuário: remover os quatro layouts não escolhidos e o seletor, e registrar a escolha neste plano.
- [ ] Itens na sidebar e indicadores diários ligados à API.
- [ ] Testes em `test/vehicles.test.mjs`, `test/service-orders.test.mjs` e `test/service-order-settings.test.mjs`: placa (máscara, formatos e conversão), schemas, payload das listas, numeração dos itens e prévia das células desabilitadas.
- [ ] Validação no navegador (desktop e celular):
  - cadastrar sistemas externos pelo menu e escolher o padrão; configurar as situações, as categorias, os pacotes, os controles e o checklist;
  - criar uma OS com veículo novo e cliente novo, com a consulta em homologação;
  - adicionar o pacote "Revisão" ao Executar, editar as listas e passar a OS pelas situações até a entrega;
  - criar duas OS ao mesmo tempo em abas diferentes e conferir números distintos;
  - percorrer os cinco layouts do pátio com 0, 1 e 30 OS abertas, no desktop e no celular;
  - reordenar por arraste e por teclado cada lista das configurações, salvar e recarregar;
  - conferir a placa da pesquisa ao lado do PDF impresso, nos dois formatos.

### Documentação

- [ ] READMEs do backend (rotas, regras, configurações, APIBrasil e glossário) e do frontend (telas e aba de configurações).
- [ ] `features-futuras.md`: acrescentar as evoluções abaixo.
- [ ] Mover este plano para `temp-docs/history/` ao concluir.

## Evoluções (fora do escopo)

- Imagens do veículo na OS (plano 16, incompleto).
- Cópia das configurações por OS, para reimprimir exatamente como saiu.
- Histórico das mudanças de situação (quem mudou e quando).
- Peças do estoque, valores e fornecedores nos itens de *Executar*.
- Integração com o sistema externo.
- Fuso horário por empresa.
- Aviso de **saldo baixo** antes do fim dos créditos (limite em variável de ambiente, com base no `balance` de cada consulta) e a exibição do saldo na área do superusuário.

## Critério de conclusão

- `owner`/`admin` configuram na aba **Ordens de serviço** os sistemas externos (com **Cadastrar novo** no menu do sistema padrão), o modo da consulta de placa, as situações, as categorias de itens, os pacotes de itens, os controles e o checklist de revisão. Um membro só vê a aba.
- Cada OS recebe o número interno seguinte da empresa, sem repetição nem lacunas por falha, inclusive em criações simultâneas.
- O pacote "Revisão" adiciona seus itens ao Executar de uma OS.
- Toda empresa, nova ou existente, começa com os valores do projeto antigo, sem duplicar ao rodar o seed de novo.
- Um membro registra a entrada de um veículo (novo ou já cadastrado) numa OS, edita relato, orçamento e execução, passa a OS pelas situações até a entrega e vê as entradas e saídas do dia na sidebar.
- O Prisma não se repete entre as OS abertas da empresa, e o número externo não se repete no mesmo sistema, inclusive em corrida.
- A consulta de placa respeita o modo da empresa. Quando o saldo fica abaixo de R$ 10,00 e quando os créditos acabam, os superusuários ativos recebem um único aviso por e-mail de cada, e o cadastro de veículos continua funcionando manualmente.
- Lint, typecheck, testes, e2e, integração e build passando nos dois projetos, com `openapi.json` e READMEs atualizados.
