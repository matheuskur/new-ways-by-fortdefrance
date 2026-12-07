<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Orientações para o frontend

Complementa o [AGENTS.md da raiz](../AGENTS.md). Configuração, rotas e fluxos implementados estão no [README.md](README.md). Os blocos `nextjs-agent-*` são gerados pelo Next.js: preserve-os.

## Comandos e validação

- Valide com `pnpm lint`, `pnpm typecheck` e `pnpm build`, conforme o escopo. `pnpm test` roda os testes de `test/*.test.mjs`; `pnpm test:e2e` exige um build prévio.
- Primitivas Shadcn: `pnpm dlx shadcn@latest add <componente>` (instala em `components/ui/`).

## Organização de pastas

- `app/`: rotas e o que pertence a uma única rota. Arquivos internos ficam em pastas privadas (`_components`, `_hooks`, `_services`); schemas e utilitários exclusivos podem ficar soltos na pasta da rota (`schemas.ts`, `calculator.ts`). Grupos: `(auth)` para telas públicas e seleção de empresa, `(private)` para o sistema com sidebar e `(superuser)` para a área do superusuário, com layout próprio e `requireSuperuser()` em cada página.
- `features/<domínio>/`: código que conhece uma entidade (usuário, organização, taxas de cartão, sessão) e é usado por mais de uma rota ou pelo shell, inclusive modais completos (configurações de usuário e de empresa). Divisão interna: `components/`, `hooks/`, `services/`, `utils/` e um único `schemas.ts`.
- `components/ui/`: primitivas visuais (Shadcn e derivados), sem regra de domínio.
- `components/layout/`: shell da área privada (sidebar, cabeçalho de navegação e abas).
- `components/`: componentes reutilizáveis sem entidade (`confirm-dialog`, `data-table`, `page-header`, `image-picker`...).
- `hooks/` e `lib/`: hooks genéricos e infraestrutura transversal (cliente HTTP, ambiente, sessão, máscaras).
- Quando um código de rota passar a ser usado por outra rota, mova-o para o `features/` correspondente em vez de importá-lo de `app/`.

## Dados, sessão e ambiente

- Server Components usam `lib/api-server.ts` (`serverGet`, sem cache); o navegador usa `lib/api.ts` (Axios pelo proxy `/backend/*`, com cookies). Valide as respostas com os schemas Zod do domínio.
- Schemas que validam respostas de rotas Nest são ligados ao contrato com `apiContract<ApiResponse<'/rota', 'método'>>()(schema)` (`lib/api-contract.ts`); o `typecheck` falha se o backend deixar de enviar o que o schema exige. Não use `satisfies z.ZodType<...>` para isso: ele não detecta campos removidos. `lib/api-types.ts` é gerado por `pnpm api:types` a partir de `../backend-nestjs/openapi.json` (rodado por `dev`, `typecheck` e `build`) e não é versionado. Rotas do Better Auth ficam fora do contrato.
- React Query: separe o cache por usuário e, quando aplicável, por empresa.
- Toda página privada chama `requireSession()` de `lib/auth-server.ts` antes de buscar dados ou renderizar; não dependa só do layout. Server Actions e Route Handlers fazem sua própria verificação. Esconder botões não autoriza uma operação: o backend revalida tudo.
- Variáveis de ambiente passam por `lib/env.ts` (Zod, somente servidor); não leia `process.env` em outros lugares.
- Saída da conta: reutilize `useLogout()` de `features/session/hooks/use-logout.ts`.
- Toasts: `toastManager.add` de `components/ui/toast.tsx`, apenas em handlers ou efeitos, nunca durante a renderização.

## Desempenho

- Modais pesados abertos por interação são carregados sob demanda com `next/dynamic`, como `LazyUserSettingsDialog` e `LazyOrganizationSettingsDialog`. Para novos casos, combine `next/dynamic`, `Suspense` e `useOpenedOnce` (`hooks/use-opened-once.ts`).
- Em `next/image`, informe `sizes` coerente com o tamanho exibido. Imagens estáticas grandes ficam em WebP, com resolução adequada ao uso.
- Ao adicionar dependências de cliente, confira o impacto com `pnpm next analyze`.

## Padrões de interface

- **Cabeçalho**: `components/page-header.tsx` (ícone, título, subtítulo e separador), inclusive nas telas de autenticação, exceto o login.
- **Conteúdo da página**: tudo abaixo do separador fica em um ou mais `SectionCard` (`components/ui/section-card.tsx`, com ícone, título, descrição e ações na prop `action`) que ocupam a área restante. Aplique `flex-1` no card e mantenha `flex-1 flex-col` na cadeia de contêineres. Em modais, use `DialogSection`, que reutiliza o `SectionCard`.
- **Botões só com ícone**: `IconButton` (`components/ui/icon-button.tsx`), que aplica `label` ao `aria-label` e ao tooltip. Em itens de lista, `tooltip` com o verbo curto ("Editar") e `label` completo ("Editar Visa"); em gatilhos de menus ou diálogos, passe o `IconButton` na prop `render`.
- **Tabelas**: sem filtros, paginação ou ordenação, use `Table` do Shadcn diretamente; com esses recursos, TanStack Table com `components/data-table.tsx` e colunas definidas no domínio.
- **Datas em modais**: modais de entidade existente exibem `EntityTimestamps` (`components/entity-timestamps.tsx`) logo antes do rodapé, dentro do grid do modal. Omita em modais de criação.
- **Confirmações e avisos**: `ConfirmDialog` (`components/confirm-dialog.tsx`, baseado no `AlertDialog`). Tom pela gravidade: `info` (azul, automático com `blockedReason`), `warning` (amarelo, como descartar alterações) e `destructive` (vermelho, padrão, para exclusões). Ajustes visuais ficam em `components/ui/alert-dialog.tsx`.
- **Formulários**: React Hook Form com schemas Zod. Prefira `register` nos inputs que expõem `ref`, `onChange` e `onBlur`; use `Controller` só quando o componente exigir `value/onValueChange`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
