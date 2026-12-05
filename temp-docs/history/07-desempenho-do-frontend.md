# 07 — Desempenho do frontend

> **Concluído em 2026-12-05.** Itens 1, 2, 4, 5 e 7 da avaliação de desempenho do mesmo dia. A animação de entrada das páginas (item 3) é proposital e ficou fora; orientações de hospedagem (item 6) foram adiadas, porque o sistema está em desenvolvimento.

## Contexto

Medições com build de produção (`next start`) e backend locais, desktop sem limitação e celular simulado (Slow 4G, CPU 4x). CLS próximo de zero e FCP abaixo de 130 ms no desktop, com dois problemas: 2 MB de imagens nas telas de autenticação e JavaScript de modais carregado em todas as páginas privadas.

## Tarefas

- [x] **1. Fundo das telas de autenticação:** `public/login-background.png` (PNG 1672×941, 2,1 MB) substituído por `login-background.webp` (960 px, qualidade 50, 42 KB). O fundo é exibido com `blur-md`, sem perda visível.
- [x] **2. Logos com `sizes`:**
  - identidade (`sizes="(min-width: 40rem) 80px, 48px"`): baixava `w=1080`, agora `w=128`;
  - marca d'água: depois removida (ver "Marca d'água substituída" no registro);
  - logo da sidebar (`sizes="48px"`).
- [x] **4. Modais sob demanda:** `LazyUserSettingsDialog` e `LazyOrganizationSettingsDialog` (com `next/dynamic`, `Suspense` e o hook `useOpenedOnce`, que monta o modal na primeira abertura e o mantém montado para a animação de saída). O `ProviderDialog` agora é `next/dynamic` em `fee-settings.tsx`.
- [x] **5. Analisador de bundle:** `pnpm next analyze --output` antes e depois. `react-easy-crop`, `@tanstack/table-core` e `@dnd-kit` saíram da carga inicial e só carregam ao abrir o modal correspondente.
- [x] **7. Polyfills:** sem alteração. O "JavaScript legado" apontado pelo Chrome é o `polyfill-module` interno do Next.js (1,4 KB, 580 bytes comprimido); a estimativa de 14 KB do Chrome é aproximada. O `browserslist` padrão do Next 16 já é moderno (Chrome/Edge/Firefox 111+, Safari 16.4+) e esse módulo não é configurável.

## Resultados

JS inicial por rota (comprimido, segundo `next analyze`):

| Rota                   | Antes  | Depois |
| ---------------------- | ------ | ------ |
| `/`                    | 440 KB | 400 KB |
| `/taxas`               | 464 KB | 440 KB |
| `/configuracoes`       | 440 KB | 400 KB |
| `/configuracoes/taxas` | 474 KB | 414 KB |
| `/empresas`            | 446 KB | 345 KB |
| `/entrar`              | 358 KB | 358 KB |

Telas de autenticação: imagens de 2.080 KB para 43 KB no total; carga completa no celular simulado de 15,5 s para 4,0 s.

### Medição final (build de produção, viewport 1440×900)

| Página                                                       | FCP desktop | LCP desktop | LCP celular simulado | CLS   | JS     |
| ------------------------------------------------------------ | ----------- | ----------- | -------------------- | ----- | ------ |
| `/entrar`, `/cadastro`, `/esqueci-senha`, `/redefinir-senha` | 72–92 ms    | 72–92 ms    | ~1.490 ms            | 0     | 294 KB |
| `/verificar-email`                                           | 80 ms       | 364 ms      | 1.752 ms             | 0     | 276 KB |
| `/empresas`                                                  | 80–92 ms    | 80–92 ms    | 1.216 ms\*           | 0     | 280 KB |
| `/`                                                          | 72–96 ms    | 72–96 ms    | 668 ms\*             | 0     | 318 KB |
| `/taxas`                                                     | 100 ms      | 432 ms      | 1.016 ms\*           | 0     | 353 KB |
| `/configuracoes`                                             | 84 ms       | 384 ms      | 944 ms\*             | 0     | 318 KB |
| `/configuracoes/taxas`                                       | 104 ms      | 440 ms      | 1.012 ms\*           | 0,005 | 329 KB |

TTFB de 9 a 36 ms no desktop; carga completa no celular simulado entre 3,6 e 4,0 s em todas as páginas (antes, 15,5 s nas telas de autenticação). \*Nas páginas privadas, o CSS (23 KB comprimido, o mesmo das públicas) veio do cache de memória do navegador, que as ferramentas de medição não conseguiram limpar; com download frio, some cerca de 800 ms ao FCP e ao LCP, como nas páginas públicas.

## Registro da implementação

- **Marca d'água substituída:** a imagem do logo com 6% de opacidade (60 KB, elemento LCP das telas de autenticação) foi removida, a pedido do usuário, e substituída por `components/brand/dashboard-motif.tsx`, uma marca d'água em SVG inline centralizada na lateral, com o grafismo de um painel digital (mostrador central com um mapa de navegação, faixas diagonais de escala e mostradores laterais de combustível e velocidade) nas cores do sistema. Versões anteriores (órbitas do logo, conta-giros tradicional e mostrador no canto) foram descartadas pelo usuário. A marca aparece só na lateral do desktop; no mobile, o rodapé fica sem decoração. Medição em `/entrar`, celular simulado, duas medições por versão:

  | Versão                            | FCP       | LCP       |
  | --------------------------------- | --------- | --------- |
  | Com marca d'água (já com `sizes`) | ~1.558 ms | ~1.690 ms |
  | Sem marca d'água                  | ~1.482 ms | ~1.482 ms |
  | Com o SVG decorativo              | ~1.484 ms | ~1.484 ms |

  No desktop, FCP e LCP ficaram em 68 ms nas três versões. Com a mudança, o elemento LCP passou a ser o SVG com o nome da empresa.

- **Marca d'água com qualidade menor (antes da remoção):** testei `quality={40}` (exige `images.qualities` no `next.config.ts`). Economizou só 4 KB (60,8 → 56,5 KB), porque o logo tem transparência, e foi revertido.
- **LCP de `/empresas` no celular simulado, com a marca d'água:** fica em cerca de 2,2 s. O trace mostra que quase todo o tempo é download da marca d'água (60 KB) disputando banda com o JavaScript, e não atraso de descoberta (31 ms). A medição anterior (1,9 s) foi feita numa aba com outra densidade de tela, então os números não são diretamente comparáveis.
- **Fora do escopo, para avaliar depois:** `zod` (34 KB) e `axios` (28 KB) estão em todas as páginas. Trocar o `axios` por `fetch` ou usar `zod/mini` reduziria a carga inicial, mas é uma refatoração maior. A foto do usuário (`UserImage`) é baixada em 512 px para exibição em 72 px.

Verificações: `pnpm lint --max-warnings 0`, `typecheck`, `test` (63), `build` e `test:e2e` (9). Os modais de usuário, de empresa e de provedor foram abertos no navegador após a mudança, e a tela de login foi conferida visualmente com o mostrador.
