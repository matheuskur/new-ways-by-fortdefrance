# Frontend Next.js

Next.js, React, TypeScript, Tailwind CSS, Shadcn, React Query e Better Auth (via backend). Regras de código para agentes: [AGENTS.md](AGENTS.md).

## Iniciar

```sh
pnpm install            # na raiz do repositório (workspace pnpm)
cp .env.example .env
pnpm dev
```

`API_URL` define a origem do backend (padrão `http://localhost:5000`; `NEXT_PUBLIC_API_URL` é aceito como alternativa). `lib/env.ts` valida o valor com Zod, somente no servidor. O Next.js encaminha `/backend/*` para essa origem, então os cookies de sessão ficam na origem do frontend. As rewrites são compiladas: reinicie o servidor ao mudar a variável e gere novo build ao mudar o destino de um deploy.

No backend, `FRONTEND_URL` aponta para a origem do frontend. Não configure domínio de cookie exclusivo do backend.

## Comandos

```sh
pnpm lint
pnpm api:types  # gera lib/api-types.ts a partir de ../backend-nestjs/openapi.json
pnpm typecheck  # roda api:types antes (assim como dev e build)
pnpm build
pnpm test       # testes unitários em test/*.test.mjs (Node.js 22.18+ ou 24+)
pnpm test:e2e   # após o build: sobe o Next.js e um backend simulado, sem banco nem contas reais
```

### Contrato da API

Os schemas Zod que validam respostas das rotas Nest são ligados ao contrato com `apiContract<ApiResponse<rota, método>>()(schema)` (`lib/api-contract.ts`). Os tipos vêm de `lib/api-types.ts`, gerado de `backend-nestjs/openapi.json` e ignorado pelo Git. Se o backend remover, renomear ou mudar o tipo de um campo que o schema exige, o `pnpm typecheck` falha. As rotas do Better Auth (`/api/auth/*`) ficam fora do contrato.

## Rotas

| Rota                          | Uso                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| `/entrar`                     | Login. Sem e-mail confirmado, mostra o aviso com "Reenviar e-mail" (403 `EMAIL_NOT_VERIFIED`)    |
| `/cadastro`                   | Cadastro por e-mail e senha (8 a 128 caracteres); envia a confirmação, sem criar sessão          |
| `/verificar-email`            | Confirma o e-mail, inicia a sessão e segue para `next` (somente caminhos internos)               |
| `/esqueci-senha`              | Solicita o link de redefinição                                                                   |
| `/redefinir-senha`            | Redefine a senha; o link vale uma vez, por 1 hora, e encerra as sessões abertas                  |
| `/convite/[id]`               | Destinatário entra ou cria conta com o e-mail convidado e aceita ou recusa o convite             |
| `/empresas`                   | Lista as empresas do usuário e seleciona a ativa                                                 |
| `/`                           | Início da área privada                                                                           |
| `/clientes`                   | Busca de clientes da empresa ativa (`?busca=&pagina=`), com cadastro, edição e exclusão em modal |
| `/taxas`                      | Calculadora de taxas de cartão da empresa ativa                                                  |
| `/codigo-radio`               | Código de desbloqueio de rádios e multimídias Renault pelo pré-código; não depende da empresa    |
| `/configuracoes/taxas`        | Provedores e bandeiras de taxas da empresa ativa (owner/admin editam)                            |
| `/user-images/[id]`           | Route Handler que redireciona para a URL temporária da foto de perfil no S3                      |
| `/superusuario`               | Área do superusuário (layout próprio): empresas, criação e busca                                 |
| `/superusuario/empresas/[id]` | Dados cadastrais e equipe da empresa: adicionar, alterar cargo e remover membros                 |
| `/superusuario/usuarios`      | Contas com dados restritos e vínculos; filtro de situação, exclusão lógica e restauração         |
| `/superusuario/superusuarios` | Superusuários, última concessão e destaque para concessões sem registro                          |

Clientes (`features/customers`): o cadastro e a edição acontecem no mesmo modal, aberto pelo botão **Novo cliente** ou pela ação Editar da tabela; ao cadastrar, a busca é filtrada pelo CPF/CNPJ do cliente criado. A busca dispara pela lupa ou pelo Enter, sem debounce, e fica na URL pela History API, sem nova renderização no servidor; `?cliente=<id>` abre o modal do cliente. O tipo (**Física · Jurídica**) é escolhido no canto da seção **Dados** (`Tabs` na variante em pílula), só no cadastro; trocar o tipo com documento, nascimento, nome fantasia ou inscrição estadual preenchidos pede confirmação e limpa esses campos. CPF, CNPJ (alfanumérico, `AA.AAA.AAA/AAAA-00`), telefone e CEP usam máscara na tela (`lib/masks.ts`) e vão sem pontuação à API; a inscrição estadual aceita só dígitos e, em branco, a empresa é gravada como isenta (`ISENTO`). Na pessoa jurídica, a chave **Preencher pelo CNPJ** (ligada por padrão, preferência guardada no navegador por usuário) consulta o CNPJ ao sair do campo: primeiro na busca de clientes (CNPJ já cadastrado abre o aviso de documento repetido) e depois no Minha Receita, direto do navegador (`lib/minha-receita.ts`, como o ViaCEP; o quadro de sócios é descartado). Os dados preenchem só os campos vazios, sem sobrescrever o que foi digitado. A situação cadastral aparece num selo ao lado do rótulo do CNPJ; a natureza jurídica, a atividade principal e o aviso de empresa não ativa (que não impede o cadastro) ficam num card no fim da seção Dados. CNPJ não encontrado ou falha liberam o preenchimento manual. O endereço é obrigatório, salvo com **Não informado** marcado. Ao sair do campo CEP, o endereço é consultado no ViaCEP direto do navegador (`lib/viacep.ts`, só o CEP sai da aplicação) e preenche logradouro, bairro, cidade e UF; Cidade e UF ficam desativados enquanto o CEP for o consultado. CEP inexistente ou falha na consulta liberam o preenchimento manual. **Estrangeiro** troca CEP e UF por país, código postal e estado/província livres, sem consulta; CPF e CNPJ são validados ao sair do campo (`lib/documents.ts`, com os mesmos casos de teste do backend). Em `CUSTOMER_DOCUMENT_TAKEN`, um aviso oferece abrir o cliente existente. A tabela mostra CPF/CNPJ formatado pelo tipo, o nome fantasia sob a razão social e o selo PJ. Só owner/admin veem a ação de excluir.

As configurações do usuário e da empresa (dados, membros, cargos, convites e remoção de membros) são modais abertos pelo shell, em `features/user` e `features/organization`.

A área do superusuário fica no grupo `app/(superuser)`, sem sidebar nem empresa ativa: cabeçalho escuro com o filete vermelho da marca e abas Empresas, Usuários e Superusuários (`components/layout/superuser-header.tsx`). O layout e cada página chamam `requireSuperuser()` (`lib/auth-server.ts`), que redireciona para `/empresas` quem não tem o papel. O acesso é um botão no canto da tela `/empresas` (auth shell), visível só para superusuários (`isSuperuser` de `lib/session.ts`); o backend revalida todas as operações. No login, uma conta excluída recebe a mensagem de conta desativada (`ACCOUNT_DELETED`).

## Sessão

- `lib/auth-server.ts` valida a sessão no servidor com `cache: "no-store"` e `disableRefresh=true`, porque Server Components não conseguem repassar o cookie renovado. Falhas de rede ou servidor mostram a tela de erro, sem tratar como logout.
- A sessão dura 2 horas e é renovada pelas consultas feitas no navegador, que recebem o `Set-Cookie` pelo proxy.
- `SessionMonitor` verifica a sessão ao mudar de rota, voltar à aba ou restaurar a página pelo histórico, sem polling. Um `401` no Axios dispara nova verificação; só a sessão ausente confirmada limpa o React Query e redireciona para `/entrar`.
- Cookie de sessão inválido redireciona para `/entrar?reason=session-expired`; `SessionNotice` mostra o toast e limpa o parâmetro. Sessões válidas em `/entrar` vão para `/empresas`.
- `useLogout()` envia `POST /api/auth/sign-out`, limpa o React Query só após confirmar a saída e impede requisições duplicadas.

## Toasts

O toast do [Coss UI](https://coss.com/ui/docs/components/toast) está registrado no layout global. Use `toastManager.add({ id, title, description, type })` em handlers ou efeitos; reutilizar o `id` atualiza a notificação. Tipos: `success`, `error`, `info`, `warning` e `loading`. Para toasts ancorados, use `anchoredToastManager` com `positionerProps.anchor`.
