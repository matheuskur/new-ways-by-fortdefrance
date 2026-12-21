# 16 — Imagens do veículo na OS

> **Plano incompleto (20/12/2026).** Adiado pelo usuário: não implementar antes de revisá-lo. Ele foi escrito antes das últimas mudanças do plano 14 e precisa destes ajustes:
>
> - [ ] **Chave da OS:** `service_order_images.service_order_id` passa a ser `int`, com FK composta `(organization_id, service_order_id)`, e as rotas usam o número interno (`/service-orders/42/images`).
> - [ ] **Situações:** as regras de "OS concluída" (exclusão de fotos só por `owner`/`admin`) passam a usar a etapa da OS (`stage` diferente de `open`), e não `open`/`closed`.
> - [ ] **Categorias de foto:** decidir se Traseira e Painel continuam fixas ou viram um cadastro nas configurações, como `CarImageCategory` no projeto antigo (`~/Documentos/code/old-projects/fortdefrance-backend`). Se virarem cadastro, entram na aba **Ordens de serviço** do plano 14.
> - [ ] **Conferir o fluxo antigo** de imagens (`os/imagens` no frontend antigo e `connect-service-order-images.dto.ts` no backend antigo) antes de fechar a interface.

**Prioridade:** alta · **Esforço:** médio (3 a 4 dias) · **Depende de:** plano 14 (ordens de serviço). Independe do plano 15.

## Objetivo

Registrar fotos do veículo em cada OS, em três categorias: **Traseira**, **Painel** e **Sem categoria**. A traseira identifica o veículo pela placa. O painel registra o KM e as luzes de alerta na entrada. As demais fotos registram avarias, peças e o que mais for útil. As fotos pertencem à OS (decisão do usuário, plano 14), e a tela do veículo mostra as fotos de todas as suas OS.

## Decisões

- **Reaproveitar o módulo `images`:**
  - habilitar o prefixo `service-order` em `IMAGE_KEYS` (`src/shared/storage/image-keys.ts`), com a chave `images/<organizationId>/service-order/<id>`;
  - o fluxo `pending` → `PUT` no S3 → `complete` com `HeadObject` continua como está, com as mesmas regras de tipo e tamanho (`MAX_IMAGE_SIZE_BYTES`);
  - o vínculo com a OS fica numa tabela nova, para a tabela `images` continuar genérica.
- **Rotas de domínio:** a tela só fala com `/service-orders/:id/images`. O service de OS chama o `ImagesService` (exportado pelo `ImagesModule`) e grava o vínculo na mesma transação que cria a imagem `pending`. Assim não sobra imagem pendente sem OS nem OS apontando para imagem de outra empresa.
- **Categorias:** enum `rear` (Traseira) e `dashboard` (Painel); a coluna nula significa Sem categoria.
  - Traseira e Painel aceitam **uma foto cada por OS** (único parcial `(service_order_id, category) where category is not null`). Na tela, enviar outra pergunta se a atual deve ser substituída (a atual passa para Sem categoria) ou excluída.
  - Sem categoria aceita até 30 fotos por OS (limite conferido no service).
  - Se a oficina quiser várias fotos de painel, basta remover o único parcial.
- **Compressão no navegador antes do envio:**
  - redimensionar para no máximo 2560 px no lado maior e gerar JPEG com qualidade 0,85 (`createImageBitmap` com `imageOrientation: 'from-image'` e `canvas.toBlob`);
  - reduz o envio pelo 4G da oficina de 5 a 12 MB para ~0,5 MB por foto;
  - corrige a rotação;
  - **remove o EXIF**, inclusive a localização do GPS (privacidade);
  - GIF não é recomprimido, e arquivos que o navegador não decodifica (HEIC fora do Safari) são enviados como vieram ou recusados com mensagem clara, conforme o tipo aceito pelo backend.
- **Leitura:**
  - a listagem devolve URLs GET pré-assinadas junto com os metadados, numa só chamada;
  - o React Query usa `staleTime` menor que `S3_URL_TTL_SECONDS` e busca de novo quando uma `<img>` falha;
  - exibição com `<img loading="lazy">`, e não `next/image`, porque o otimizador buscaria o S3 com URLs que expiram;
  - nunca persistir nem registrar as URLs.
- **Exclusão:** apaga o vínculo e a linha de `images` numa transação e, **depois do commit**, o objeto no S3. Uma falha no S3 é registrada (sem a URL) e deixa um objeto órfão, recolhido pela limpeza.
- **Limpeza:** ao enviar uma foto, a API remove as imagens `pending` do prefixo `service-order` da mesma empresa com mais de 24 horas (linha, vínculo e objeto, se houver), como já acontece nas fotos pessoais.
- **Permissões:** qualquer membro envia, recategoriza e exclui fotos de uma OS aberta. Numa OS concluída, só `owner`/`admin` excluem; os demais membros continuam enviando e recategorizando.

## Entidade `service_order_images`

| Coluna             | Tipo          | Obrigatório | Regra                                                                     |
| ------------------ | ------------- | ----------- | ------------------------------------------------------------------------- |
| `image_id`         | `uuid`        | Sim         | Chave primária e FK para `images`, `on delete cascade`                    |
| `service_order_id` | `uuid`        | Sim         | FK para `service_orders`, `on delete cascade`                             |
| `category`         | enum          | Não         | `rear`, `dashboard` ou nulo (Sem categoria)                               |
| `position`         | `int`         | Sim         | Ordem dentro de Sem categoria                                             |
| Datas e autoria    | —             | Sim         | `created_at`, `updated_at`, `created_by` e `updated_by`                   |

- Índice em `(service_order_id)`. Único parcial por categoria, como descrito acima.
- `organization_id` não é repetido aqui: vem da OS e da imagem, que o service confere serem da empresa ativa.

## API

| Método e rota                                              | Ação                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `POST /service-orders/:id/images`                          | `{ category }` → cria a imagem `pending` com o vínculo e devolve `id`, `url`, `method`, `headers` e `expiresIn` |
| `POST /service-orders/:id/images/:imageId/complete`        | Confirma pelo `ImagesService.complete`; idempotente                                        |
| `GET /service-orders/:id/images`                           | Fotos `ready` com categoria, autoria e URL de leitura, ordenadas por categoria e posição    |
| `PATCH /service-orders/:id/images/:imageId`                | `{ category }` → recategoriza (`409 SERVICE_ORDER_IMAGE_SLOT_TAKEN` se Traseira ou Painel estiver ocupada) |
| `PUT /service-orders/:id/images/order`                     | Reordena Sem categoria                                                                     |
| `DELETE /service-orders/:id/images/:imageId`               | Exclui (204)                                                                               |
| `GET /vehicles/:id/images?page=`                           | Fotos de todas as OS do veículo, agrupadas por OS (data de entrada, Prisma e OS Sinos), 5 OS por página |

- O detalhe e a lista de OS do plano 14 ganham `imageCount` e o id da foto Traseira (para uma miniatura futura no pátio).
- Erros: `SERVICE_ORDER_IMAGE_SLOT_TAKEN`, `SERVICE_ORDER_IMAGE_LIMIT`, `SERVICE_ORDER_IMAGE_NOT_FOUND` e os 400 de tipo e tamanho que o `complete` já devolve.

## Interface (pensada do zero)

### Seção **Fotos** no detalhe da OS

Um `SectionCard` na coluna lateral (que ocupa a largura toda no celular):

- **Dois espaços fixos lado a lado, Traseira e Painel,** em proporção 4:3:
  - vazios, mostram um contorno ilustrado (traseira de carro e velocímetro, ícones `lucide`) com os botões **Câmera** (`capture="environment"`, só em telas de toque) e **Enviar**;
  - preenchidos, mostram a foto com o rótulo no canto.
- **Outras fotos:** grade de miniaturas quadradas com um bloco "+" no fim, reordenável por arrastar (`@dnd-kit/sortable`).
- **Arrastar arquivos** sobre a seção destaca os três destinos: soltar num espaço fixo define a categoria, e soltar na grade envia como Sem categoria. Dá para selecionar várias fotos de uma vez, e elas vão para Sem categoria.
- **Fila de envio:**
  - cada arquivo vira um bloco com a prévia local (`URL.createObjectURL`), a barra de progresso (`onUploadProgress` do Axios no `PUT`) e as ações cancelar e tentar de novo;
  - até 3 envios ao mesmo tempo;
  - a compressão acontece antes, com o estado "Preparando…";
  - sair da página com envios em andamento pede confirmação (`beforeunload` e `ConfirmDialog` `warning` na navegação interna).
- **Visualizador:**
  - `Dialog` em tela cheia, com setas, teclado (← → Esc) e deslizar no celular;
  - zoom por pinça e duplo clique;
  - barra com a categoria (botões segmentados Traseira, Painel e Sem categoria), **Baixar**, **Excluir** (`ConfirmDialog` `destructive`) e quem enviou e quando;
  - carregado sob demanda (`next/dynamic` + `useOpenedOnce`).

### Nova OS

A página `/ordens-de-servico/nova` (plano 14) ganha o bloco **Fotos** com os mesmos três destinos. Os arquivos ficam só no navegador até a OS ser criada. Ao salvar:

1. a OS é criada;
2. um diálogo de progresso envia as fotos;
3. o diálogo redireciona ao detalhe;
4. se alguma falhar, ele lista as falhas com **Tentar de novo** e **Continuar sem elas**; a OS já existe e as fotos podem ser enviadas depois no detalhe.

### Pátio e veículo

- O cartão do pátio mostra o contador de fotos (ícone `Camera` e o número) e um alerta discreto quando falta Traseira ou Painel. Para a oficina, isso funciona como lembrete do procedimento de entrada.
- A aba **Fotos** do modal do veículo é uma galeria agrupada por OS (cabeçalho com a data de entrada, o Prisma, a OS Sinos e o link para a OS), paginada por "Carregar mais", e abre o mesmo visualizador.

## Tarefas

### Backend

- [ ] Prefixo `service-order` em `IMAGE_KEYS`; exportar o `ImagesService` com métodos internos para criar `pending` dentro de uma transação recebida e para excluir com remoção posterior no S3.
- [ ] Modelo `ServiceOrderImage` em `service-orders.prisma`, com o enum de categoria e o único parcial; migração com `db:generate`.
- [ ] Rotas acima no módulo `service-orders` e `GET /vehicles/:id/images` no módulo `vehicles`; `imageCount` nas respostas de OS.
- [ ] Limpeza de pendentes do prefixo `service-order` (mais de 24 h), fora de transação e depois do commit.
- [ ] Testes:
  - unitários: vínculo e imagem na mesma transação, limite de 30, espaço ocupado e exclusão com S3 depois do commit (S3 simulado);
  - e2e: isolamento entre empresas (imagem de outra empresa, OS de outra empresa), permissões em OS concluída e tipos e tamanhos recusados;
  - integração: único parcial por categoria, cascata ao apagar a imagem e envios simultâneos para Traseira.
- [ ] README do backend: fluxo das fotos de OS e permissões do bucket (já cobertas por `images/*`). `openapi:export`.

### Frontend

- [ ] `lib/image-compression.ts`: redimensionar, orientar, converter para JPEG e remover EXIF, com testes de cálculo de dimensões em `test/`.
- [ ] `features/service-orders/` (ou `features/service-order-images/`, se crescer):
  - schemas e services;
  - `useServiceOrderImages` e `useImageUploadQueue` (fila com concorrência 3, progresso, cancelamento e nova tentativa);
  - componentes `ServiceOrderPhotos`, `PhotoSlot`, `PhotoGrid`, `PhotoDropzone` e `PhotoViewer` (lazy).
- [ ] Bloco Fotos na Nova OS, com o diálogo de envio depois da criação.
- [ ] Contador e alerta no cartão do pátio; aba Fotos no modal do veículo.
- [ ] Validação no navegador:
  - desktop: arrastar arquivos e reordenar;
  - celular, ou emulação com `capture`: câmera, compressão (conferir o tamanho enviado e a ausência de EXIF) e rotação correta.
- [ ] README do frontend. Mover este plano para `history/` ao concluir.

## Riscos

- **URLs expiram com a tela aberta** (TTL padrão de 300 s): a nova busca no `onError` da `<img>` e o `staleTime` cobrem o caso. Se incomodar, aumentar `S3_URL_TTL_SECONDS` (máximo 3600).
- **Galerias grandes carregam fotos de 2560 px:** sem miniaturas, a grade baixa o arquivo inteiro. Aceitável no volume de uma OS. Miniaturas geradas no navegador (um segundo objeto de ~400 px enviado junto) ficam nas evoluções.
- **HEIC:** o iPhone converte para JPEG ao escolher pelo `<input>` na maioria dos casos. Conferir num aparelho real.
- **Magalu Cloud sem PUT condicional:** já tratado por `S3_USE_CONDITIONAL_UPLOAD=false`.

## Evoluções (fora do escopo)

- Miniaturas e foto da Traseira no cartão do pátio.
- Fotos no PDF da OS ou num relatório de entrada para o cliente.
- Leitura automática da placa e do KM pelas fotos.
- Anotações sobre a foto (marcar avarias).

## Critério de conclusão

- Um membro envia fotos da Traseira, do Painel e sem categoria a uma OS, pelo computador e pela câmera do celular, recategoriza, reordena, vê em tela cheia e exclui conforme as permissões.
- Fotos enviadas ficam com no máximo 2560 px, sem EXIF e na orientação correta.
- A tela do veículo mostra as fotos de todas as suas OS.
- Nenhuma rota recebe bytes de arquivo; as imagens de outra empresa não são acessíveis.
- Lint, typecheck, testes, e2e, integração e build passando, com `openapi.json` e READMEs atualizados.
