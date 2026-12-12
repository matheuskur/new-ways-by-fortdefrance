# Features futuras

Ideias registradas como "fora do escopo" nos planos, em TODOs do código e nos pedidos do usuário. Não são planos: quando uma delas for priorizada, vira um `NN-assunto.md`.

## ABAC

## Clientes

- Consultar o ViaCEP pelo backend (hoje a consulta é feita direto do navegador), se for preciso cache, limite de uso ou validar a cidade com o código do IBGE.
- Obter a data de nascimento pelo CPF.
- Vincular clientes a ordens de serviço e veículos.
- Importar e exportar clientes em lote.
- Restaurar clientes excluídos pela tela.

## Ordens de serviço

- Sistema de ordens de serviço (OS).
- Ligar os indicadores "Entradas hoje" e "Saídas hoje" da sidebar às OS (TODO em `sidebar-daily-indicators.tsx`).

## Superusuário e segurança

- Autenticação em dois fatores para superusuários (plugin `twoFactor`), recomendada como próximo passo.
- Tela de histórico da auditoria.
- Excluir empresas.
- Leitura dos dados operacionais das empresas (taxas e domínios futuros) pela área do superusuário, com rotas próprias.
- Criar contas, editar dados pessoais, trocar senhas e entrar na conta de outro usuário (hoje fora do escopo de propósito).

## Contas e LGPD

- Exclusão da própria conta pelo usuário.
- Exclusão física, anonimização e prazo de retenção de dados pessoais.
- Esconder contas excluídas nas telas do proprietário da empresa.

## Autoria e auditoria

- Exibir autoria nas demais entidades (empresa, membros, imagens).
- Histórico completo de alterações fora da área do superusuário (auditoria geral), por exemplo a remoção de membro pelo proprietário.
- Preencher o autor das linhas antigas.

## Infraestrutura (planos já escritos e pendentes)

- 03: integração contínua com GitHub Actions.
- 04: testes de integração com PostgreSQL e S3 reais, mais cobertura HTTP e testes no navegador.
- 06: arquivar `zexperiments/`.
- Prisma (sobra do plano 12): _squash_ das migrações numa linha de base sem `uuidv7()`, para dispensar o PostgreSQL 18, e testes de integração na versão mínima do PostgreSQL aceita pelo Prisma 7.
