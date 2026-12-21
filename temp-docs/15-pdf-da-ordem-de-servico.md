# 15 — PDF da ordem de serviço

**Prioridade:** alta · **Esforço:** médio (2 a 3 dias) · **Depende de:** planos 13a (clientes pessoa jurídica) e 14 (ordens de serviço)

## Objetivo

Gerar o PDF da OS com o design já pronto em `zexperiments/frontend-next-old/src/app/(pdf)/_reference/os/pdf/`. **O layout do PDF é mantido como está**: cores (`pdfTheme`), medidas, seções, quebras de página e rodapé da segunda página. O que muda é a fonte dos dados (a API do plano 14) e a forma de gerar o arquivo.

O PDF de etiquetas de nota fiscal (`notas-fiscais/pdf`), que está na mesma pasta, fica fora deste plano porque depende de notas fiscais, que ainda não existem.

## O que o PDF contém (referência)

| Componente antigo                  | Conteúdo                                                                                       | Dados no plano 14                                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `service-order-identification`     | Placa desenhada (Mercosul ou antiga), modelo, KM inicial, cliente, CPF ou CNPJ, celular ou telefone, Prisma grande, corta-corrente, data de entrada e número externo com o rótulo "OS <sistema>" | OS, veículo e cliente da OS                            |
| `service-order-customer-report`    | Relato com Nº, V e S; células desabilitadas pela categoria; ao menos 5 linhas e 4 em branco    | itens `customer_report` e categorias                   |
| `service-order-review-checks`      | Caixas de controle depois do relato (`admin`) e do executar (`execute`)                        | `service_order_controls`                              |
| `service-order-review-checklist`   | Só no tipo `revisao`: R1…Rn com OK / NÃO OK / NÃO POSSUI, em branco ou pergunta                | `review_checklist_items`                               |
| `service-order-quote-table`        | A orçar: Nº, peça/serviço e motivo; quebra de página antes, exceto no tipo `rapida`            | itens `quote` (número e descrição)                     |
| `service-order-execute-table`      | Executar: E, descrição, Ped, Sep e Sis; células desabilitadas pela categoria                   | itens `execute` e categorias                           |
| `service-order-footer`             | Faixa fixa na 2ª página (ou na 3ª, quando o checklist quebra antes) com placa, modelo, KM, cliente, OS e Prisma | idem                                                   |

Ajustes de dados em relação ao antigo:

- O A orçar continua imprimindo "-" no Nº e "Solicitação Cliente" no motivo, como no antigo, porque os itens só têm número e descrição.
- O rótulo "OS SINOS", fixo no antigo, passa a ser "OS " + o nome do sistema externo da OS (`external_systems.name`); sem sistema, o campo não é impresso. No rodapé, o rótulo continua "OS".
- As categorias dos itens vêm por chave estrangeira, e não pelo nome: `getDisabledCellsByCategory` passa a indexar pelo id da categoria, inclusive as arquivadas.
- O resultado `blank` do checklist imprime a célula de resultado vazia; o componente antigo já tratava assim os tipos diferentes de `Check` e `Question`.
- O corta-corrente vem do veículo, e não da OS.
- O "Modelo" (antes `vehicleBrandModel`) imprime `marca + modelo` do veículo ("HONDA ACCORD").
- O desenho da placa (Mercosul ou antiga) é reconhecido pelo texto de `plate`, como no PDF antigo (`getVehiclePlateFormat`), porque a placa é gravada como está no carro. Nenhum campo de formato é gravado.
- O rótulo do documento é "CPF" ou "CNPJ" conforme o tipo do cliente (plano 13a), como no antigo (`customer.type === "COMPANY"`), com `formatDocument` (inclusive o CNPJ alfanumérico).
- O autor do `Document` passa de "Fort de France" fixo para o nome da empresa ativa.
- O título do documento passa a ser o número interno, `OS 0042` (`formatServiceOrderNumber`), porque agora toda OS tem um. No antigo, era o número externo ou o Prisma.

## Decisões

- **Geração no servidor, por Route Handler:**
  - `GET /ordens-de-servico/[id]/pdf` (`app/(private)/ordens-de-servico/[id]/pdf/route.ts`) valida a sessão, busca os dados por `serverGet` e responde `application/pdf` com `Content-Disposition: inline; filename="os-0042.pdf"` (`[id]` é o número interno da OS) e `Cache-Control: private, no-store`;
  - gera com `renderToBuffer` do `@react-pdf/renderer`;
  - o navegador abre o visualizador nativo, de onde a pessoa imprime;
  - motivos: sem `BlobProvider`, sem a página intermediária "Gerando PDF..." e sem as ~500 KB da biblioteca no bundle do cliente.
  - **Alternativa, se o `@react-pdf/renderer` não funcionar no runtime Node do Next 16:** página cliente com `BlobProvider` carregado por `next/dynamic` (`ssr: false`), como no projeto antigo. Conferir antes de portar os componentes (ver Tarefas).
- **Um único endpoint de dados:** `GET /service-orders/:id/print` devolve num só objeto a OS, o veículo, o cliente, os itens, as categorias usadas, os controles ativos, o checklist ativo (só para `revisao`) e o nome da empresa. Isso evita as seis consultas do PDF antigo. O schema da resposta fica ligado ao contrato com `apiContract`.
- **Lugar no código:** `features/service-orders/pdf/`, com um arquivo por componente, como no antigo, sem o sufixo `.txt`, com imports novos e tipos vindos do schema de impressão. `formatVehiclePlate` e `getVehiclePlateFormat` vão para `features/vehicles/utils/plate.ts`, compartilhados com o `VehiclePlateBadge` da interface.
- **Regras de paginação** (linhas mínimas de 28 ou 17, quebra antes do checklist acima de 17 linhas de relato e página do rodapé) passam para funções puras em `features/service-orders/pdf/layout.ts`, testáveis sem renderizar.
- Os arquivos de referência em `zexperiments/` continuam intactos até o plano 06 (arquivar `zexperiments/`).

## Tarefas

- [ ] Ler em `node_modules/next/dist/docs/` o guia de Route Handlers e o de `serverExternalPackages` do Next 16.
- [ ] `pnpm --filter frontend-nextjs add @react-pdf/renderer` e prova de conceito: um Route Handler que gera um PDF de uma página em `pnpm dev` e em `pnpm build && pnpm start`. Se falhar, registrar o motivo aqui e seguir pela alternativa com `BlobProvider`.
- [ ] Backend: `GET /service-orders/:id/print` (schema próprio, empresa da sessão, `Cache-Control: private, no-store`), testes e2e e `openapi:export`.
- [ ] Frontend:
  - schema `serviceOrderPrintSchema` com `apiContract`;
  - portar os 12 componentes de `os/pdf/_components` para `features/service-orders/pdf/`, mantendo os estilos e a geometria;
  - `layout.ts` com as regras de linhas e quebras;
  - Route Handler com `requireSession()` próprio, empresa ativa e resposta 404 amigável (página simples) quando a OS não existe ou é de outra empresa.
- [ ] Botão **Imprimir** no detalhe da OS e no menu do cartão do pátio: abre o PDF em nova aba (`target="_blank"`, `rel="noreferrer"`).
- [ ] Testes em `test/service-orders-pdf.test.mjs`:
  - regras de `layout.ts` (tipo rápida em 1 página, normal em 2 e revisão com relato longo em 3);
  - formato da placa;
  - geração de um PDF de exemplo com `renderToBuffer`, conferindo o cabeçalho `%PDF` e o número de páginas.
- [ ] Conferência visual: gerar PDFs dos três tipos com os mesmos dados no projeto antigo (se possível) ou contra capturas do usuário, e comparar lado a lado.
- [ ] README do frontend (rota do PDF) e do backend (rota `print`). Mover este plano para `history/` ao concluir.

## Riscos

- **Compatibilidade do `@react-pdf/renderer` com Next 16 e React 19.3:** é a primeira tarefa justamente por isso, e a alternativa está definida.
- **Fontes:** o PDF usa as fontes padrão Helvetica, sem acentos problemáticos em WinAnsi. Se aparecer caractere fora do conjunto (por exemplo, "ã" em maiúsculas em algum glifo), registrar uma fonte TTF própria.
- **Listas vigentes:** reimprimir uma OS antiga usa as listas atuais (decisão do plano 14).

## Critério de conclusão

- **Imprimir** abre o PDF da OS no visualizador do navegador, com o layout do projeto antigo, para os tipos normal, rápida e revisão.
- Uma OS de outra empresa ou sem sessão não gera PDF.
- Lint, typecheck, testes e build passando, com `openapi.json` atualizado.
