# 01 — Conformidade com as regras dos AGENTS.md

> **Concluído em 2026-12-05.** Todas as tarefas foram implementadas. Desvios e decisões estão em "Registro da implementação", no fim do arquivo.

**Prioridade:** alta · **Esforço:** pequeno (meio dia) · **Depende de:** nada

## Objetivo

Corrigir os desvios das regras do `frontend-nextjs/AGENTS.md` e do `backend-nestjs/AGENTS.md` encontrados na avaliação de 2026-12-04 e zerar os avisos do lint.

## Tarefas

### Frontend

- [x] **Dependência de `lib/` para `app/`.** `lib/header-tabs.ts` importa `settingsTabs` de `app/(private)/configuracoes/tabs.ts`, e a configuração das abas é do shell. Mover a lista de abas e o tipo `HeaderTabsConfig` para `components/layout/` (por exemplo, `components/layout/header-tabs-config.ts`) e manter em `lib/header-tabs.ts` só a lógica genérica de resolução, ou movê-la junto. Depois, nenhum arquivo fora de `app/` importa `@/app/...`.
- [x] **`requireSession()` em `/configuracoes`.** Chamar em `app/(private)/configuracoes/page.tsx`, como nas outras páginas privadas.
- [x] **`SectionCard` em `/taxas`.** Trocar o `Card` de `app/(private)/taxas/_components/fee-calculator.tsx` por `SectionCard` (ícone, título, descrição; ações em `action`), mantendo `flex-1`.
- [x] **`SectionCard` em `/empresas`.** Fazer o mesmo em `app/(auth)/empresas/_components/organizations-list.tsx`, alinhado às demais telas de autenticação.
- [x] **`IconButton` no campo de senha.** Em `components/password-input.tsx`, usar `IconButton` (repassando `aria-controls` e `aria-pressed`) no lugar de `Button` + `Tooltip` manuais.
- [x] **Avisos do lint:**
  - `components/brand/business-brand.tsx`: `alt` nas imagens (`alt=""` se forem decorativas) e remover a prop `compact`, que não é usada (ou implementá-la);
  - `<img>` em `app/(auth)/layout.tsx` e `business-brand.tsx`: usar `next/image` ou, se for SVG estático sem ganho de otimização, desativar a regra na linha com um comentário justificando.

### Backend

- [x] **Módulo `user` vazio.** Remover `src/modules/user/` (controller e service vazios) e o `UserModule` de `src/app.module.ts`.

## Critério de conclusão

- `pnpm lint` do frontend sem erros e sem avisos; `pnpm typecheck`, `pnpm test` e `pnpm build` passando.
- `pnpm build`, `pnpm lint` e `pnpm test` do backend passando.
- `grep -rn '@/app/' frontend-nextjs/{lib,components,features}` sem resultados.

## Registro da implementação

- **Abas do cabeçalho:** a configuração (`HeaderTabsConfig`, abas de configurações e `resolveHeaderTabs`) foi unificada em `components/layout/header-tabs-config.ts`. Foram removidos `lib/header-tabs.ts` e `app/(private)/configuracoes/tabs.ts`.
- **Calculadora (`/taxas`):** o conteúdo foi para um `SectionCard` "Simulação de parcelamento". As margens `mt-3` deram lugar ao espaçamento do próprio card.
- **Empresas (`/empresas`):** o card "Suas empresas" virou `SectionCard`, com descrição. Fora do escopo original, o botão "Entrar" de cada empresa, que também montava `Button` + `Tooltip` à mão, passou a usar `IconButton` (`tooltip="Entrar"`, `label` com o nome da empresa).
- **`IconButton` sem wrapper:** no campo de senha e no botão "Entrar", o `<span>` que envolvia o botão saiu. Por isso, o tooltip não aparece enquanto o botão estiver desabilitado, como já acontece nos outros `IconButton`.
- **Imagens:** `business-brand.tsx` e `app/(auth)/layout.tsx` usam `next/image`. O SVG é servido sem otimização automaticamente, conforme a documentação do Next.js. O texto alternativo do SVG da empresa era "Não foi possível carregar a empresa" e foi corrigido para o texto da imagem: "Fort de France — Diagnóstico Inteligente".
- **Backend:** `src/modules/user/` foi removido e o `UserModule` saiu de `app.module.ts`.

Verificações: frontend com `pnpm lint --max-warnings 0`, `typecheck`, `test` (63), `build` e `test:e2e` (9); backend com `build`, `lint` e `test` (178), todos passando.
