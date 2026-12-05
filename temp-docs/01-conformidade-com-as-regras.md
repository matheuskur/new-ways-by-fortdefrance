# 01 — Conformidade com as regras dos AGENTS.md

**Prioridade:** alta · **Esforço:** pequeno (meio dia) · **Depende de:** nada

## Objetivo

Corrigir os desvios das regras do `frontend-nextjs/AGENTS.md` e do `backend-nestjs/AGENTS.md` encontrados na avaliação de 2026-12-04 e zerar os avisos do lint.

## Tarefas

### Frontend

- [ ] **Dependência de `lib/` para `app/`.** `lib/header-tabs.ts` importa `settingsTabs` de `app/(private)/configuracoes/tabs.ts`, e a configuração das abas é do shell. Mover a lista de abas e o tipo `HeaderTabsConfig` para `components/layout/` (por exemplo, `components/layout/header-tabs-config.ts`) e manter em `lib/header-tabs.ts` só a lógica genérica de resolução, ou movê-la junto. Depois, nenhum arquivo fora de `app/` importa `@/app/...`.
- [ ] **`requireSession()` em `/configuracoes`.** Chamar em `app/(private)/configuracoes/page.tsx`, como nas outras páginas privadas.
- [ ] **`SectionCard` em `/taxas`.** Trocar o `Card` de `app/(private)/taxas/_components/fee-calculator.tsx` por `SectionCard` (ícone, título, descrição; ações em `action`), mantendo `flex-1`.
- [ ] **`SectionCard` em `/empresas`.** Fazer o mesmo em `app/(auth)/empresas/_components/organizations-list.tsx`, alinhado às demais telas de autenticação.
- [ ] **`IconButton` no campo de senha.** Em `components/password-input.tsx`, usar `IconButton` (repassando `aria-controls` e `aria-pressed`) no lugar de `Button` + `Tooltip` manuais.
- [ ] **Avisos do lint:**
  - `components/brand/business-brand.tsx`: `alt` nas imagens (`alt=""` se forem decorativas) e remover a prop `compact`, que não é usada (ou implementá-la);
  - `<img>` em `app/(auth)/layout.tsx` e `business-brand.tsx`: usar `next/image` ou, se for SVG estático sem ganho de otimização, desativar a regra na linha com um comentário justificando.

### Backend

- [ ] **Módulo `user` vazio.** Remover `src/modules/user/` (controller e service vazios) e o `UserModule` de `src/app.module.ts`.

## Critério de conclusão

- `pnpm lint` do frontend sem erros e sem avisos; `pnpm typecheck`, `pnpm test` e `pnpm build` passando.
- `pnpm build`, `pnpm lint` e `pnpm test` do backend passando.
- `grep -rn '@/app/' frontend-nextjs/{lib,components,features}` sem resultados.
