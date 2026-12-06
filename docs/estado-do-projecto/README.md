# Estado do Projecto SME Agendamentos

> Documento de passagem de contexto. Resume o que está implementado no repositório, o que foi efectivamente validado e o trabalho ainda necessário. Não tratar funcionalidades apenas escritas como certificadas para produção.

**Última revisão:** 5 de Dezembro de 2026

**Estado geral:** aplicação integrada funcional em ambiente local; integrações institucionais reais permanecem pendentes.

## Nova ronda de correcções

- **19 de Novembro de 2026:** solicitado corrigir os indicadores vermelhos apresentados pelo VS Code nas áreas `components`, `web` e `apps`. A causa ainda não foi confirmada; a investigação deve começar pelos diagnósticos actuais do workspace. Registar aqui as causas encontradas, alterações e validações antes de encerrar a ronda.
- **Diagnóstico desta ronda:** os diagnósticos actuais reportam imports não resolvidos de `next`, `react`, `framer-motion`, `lucide-react` e outros pacotes em `apps/web/components`/`apps/web/app`. Os erros em JSX e parâmetros implícitos são consequência da ausência dos tipos/dependências. A tentativa anterior de `corepack pnpm install` falhou por `ECONNRESET` no registry npm; a solução prioritária é instalar as dependências e voltar a validar, não ocultar estes erros no TypeScript.
- **Nova tentativa:** `corepack pnpm install` está a descarregar parcialmente as dependências, mas continua com `ECONNRESET`, `ENOTFOUND` e `ERR_SOCKET_TIMEOUT` no registry. A conclusão ainda não foi confirmada; não foram executados typecheck, lint ou build.

## Visão geral

Plataforma web para pedidos e agendamentos do Serviço de Migração e Estrangeiros de Angola. O objectivo é permitir que utentes acompanhem processos e obtenham uma presença por posto, enquanto técnicos e gestores administram pedidos, filas, capacidade e horários.

O código segue nomenclatura inglesa; a interface e este documento usam Português. A solução está dividida em `apps/web` (Next.js) e `apps/api` (NestJS), com Prisma/PostgreSQL e Redis/BullMQ.

## Estado verificado

| Área | Estado | Evidência / limite |
|---|---|---|
| Estrutura monorepo | Implementada | `pnpm-workspace.yaml`, `apps/api` e `apps/web` presentes. |
| Docker Compose | Validado estaticamente | `docker compose --env-file .env.example config` terminou com sucesso. Os serviços não foram iniciados. |
| PostgreSQL / schema | Schema escrito | Prisma aponta para PostgreSQL; o diagnóstico do editor não reportou erros no schema. Não houve validação por Prisma CLI nem ligação ao banco. |
| Prisma migrations | Migration presente; aplicação pendente | `20261120201043_initial_sme_schema` existe. Não foi aplicada porque o daemon Docker não está activo nesta sessão. |
| Dependências | Instaladas | pnpm 9.15.5, Node 24.15.0 e Prisma 7.10.1 disponíveis no workspace. |
| Docker Desktop | Pendente | Cliente Docker/Compose disponível, mas sem ligação ao daemon Linux; PostgreSQL, Redis e pgAdmin não iniciaram. |
| Build / lint / typecheck | Validados | Typecheck, lint recursivo, build de API/web e `prisma validate` concluíram com sucesso em 28/11/2026. Não há fluxo E2E validado sem banco. |
| JSON de configuração | Validado | Manifestos e configurações JSON foram analisados com Node sem erros. |

## O que está implementado em código

### Infraestrutura e workspace

- Workspace pnpm com aplicações web e API, scripts de desenvolvimento, build, lint, typecheck e Prisma.
- Compose com PostgreSQL 16, Redis 7 e pgAdmin 4.
- Volumes nomeados para os dados de PostgreSQL, Redis e pgAdmin; portas expostas apenas em `127.0.0.1`.
- PostgreSQL e Redis exigem passwords definidas no `.env`, sem credenciais implícitas no Compose.
- `.env.example` contém parâmetros de desenvolvimento. Os valores de exemplo não são segredos de produção.
- Corepack é usado nos scripts da raiz para funcionar em Windows sem instalação global de pnpm.

### Backend

Módulos Nest registados: autenticação, utilizadores, serviços, postos, pedidos, agendamentos, filas, notificações e dashboard. Há validação global de DTOs, filtro HTTP de erros, Swagger em `/docs`, Helmet, CORS configurável e throttling.

Endpoints e fluxos incluídos no código:

- Registo, login por NIF/telemóvel/email, perfil da sessão, logout e refresh.
- Refresh token em cookie `HttpOnly`; access token curto na resposta. Passwords protegidas com bcrypt.
- Recuperação de senha por email quando SMTP estiver configurado.
- Pesquisa e gestão administrativa de utilizadores, roles e estado de conta.
- Catálogo de serviços e postos; capacidade diária e associações serviço/posto.
- Pedidos em rascunho, submissão, pagamento de demonstração, análise, aprovação, solicitação de documentos e rejeição.
- Upload/download privado de documentos PDF, JPEG e PNG, até 10 MB por ficheiro, com verificação de assinatura MIME, checksum, cifragem AES-256-GCM em repouso e auditoria.
- Fila virtual por posto/serviço, prioridade, convocação, libertação da convocação e estimativa de espera.
- Criação de slots, consulta de disponibilidade, reserva, cancelamento e reagendamento com actualização transaccional da capacidade.
- Registo de atendimento concluído ou ausência, com retorno à fila em caso de não comparência.
- Notificações in-app e lembretes BullMQ. O worker verifica se o agendamento continua activo antes de criar o lembrete.
- Dashboard operacional e exportação CSV no backoffice.

### Frontend

- Next.js 15 App Router, TypeScript, Tailwind, configuração shadcn/ui, React Hook Form, Zod, TanStack Query, Zustand, date-fns, Lucide e Framer Motion declarados nos pacotes.
- Login, registo, recuperação/redefinição de senha, dashboard, criação e acompanhamento de pedidos, upload de documentos, agenda do utente, perfil e notificações.
- Backoffice com análise de pedidos, utilizadores, postos, serviços, filas, slots/agenda e relatórios CSV.
- Layout responsivo com estados de carregamento, vazio e erro nos principais ecrãs.
- O refresh token não é persistido no armazenamento JavaScript. A sessão é restaurada usando cookie HttpOnly.

## Banco de dados

O schema em `apps/api/prisma/schema.prisma` define PostgreSQL, enums de estado, relações, índices, valores decimais para emolumentos, campos de auditoria e soft delete onde aplicável.

Entidades/modelos principais:

- Utilizadores, roles e associação utilizador-role.
- Serviços, postos e associação posto-serviço.
- Pedidos, documentos e histórico de estados.
- Slots, agendamentos e entradas da fila.
- Notificações, refresh sessions, tokens de recuperação e audit logs.

Prisma Client usa `@prisma/adapter-pg`; a URL é lida de `DATABASE_URL` por `apps/api/prisma.config.ts`. O pgAdmin pode ligar ao serviço `postgres` quando executado no Compose, ou a `localhost:5432` quando executado no host.

Existe uma migration inicial em `apps/api/prisma/migrations/20261120201043_initial_sme_schema/`. A migration não foi aplicada ao PostgreSQL desta máquina; a presença do ficheiro SQL não significa que as tabelas já existam no banco.

Documentos locais usam AES-256-GCM e a chave Base64 de 32 bytes `DOCUMENT_STORAGE_ENCRYPTION_KEY`. A chave está no `.env` local ignorado pelo Git; mantenha cópia segura da chave junto das cópias de segurança dos documentos.

## Como iniciar quando o ambiente estiver disponível

1. Iniciar Docker Desktop e confirmar que o daemon Linux está activo.
2. Copiar `.env.example` para `.env` e substituir os segredos locais. Definir também todas as variáveis `SEED_ADMIN_*` para provisionar o administrador inicial.
3. Na raiz do projecto, instalar dependências:

   ```powershell
   corepack pnpm install
   ```

4. Iniciar PostgreSQL, Redis e pgAdmin:

   ```powershell
   corepack pnpm infra:up
   ```

5. Gerar Prisma Client e criar/aplicar a migration inicial:

   ```powershell
   corepack pnpm db:generate
   corepack pnpm db:migrate
   ```

   Na primeira execução, o Prisma pode pedir um nome para a migration; usar `initial-sme-schema`. Confirmar no PostgreSQL que as tabelas foram criadas antes de prosseguir.

6. Criar roles, serviços, posto inicial e administrador configurado:

   ```powershell
   corepack pnpm db:seed
   ```

7. Iniciar aplicações:

   ```powershell
   corepack pnpm dev
   ```

A API deverá responder em `http://localhost:4000/api/v1/health`; Swagger em `http://localhost:4000/docs`; o frontend em `http://localhost:3000`; pgAdmin em `http://localhost:5050`.

O comando `corepack pnpm infra:down` não remove os volumes. Não usar `docker compose down -v` sem intenção explícita de apagar os dados locais.

## Pendências prioritárias

### P0: conseguir executar e certificar a base

- ✅ Docker Desktop/engine operacional em ambiente local.
- ✅ PostgreSQL, Redis e pgAdmin iniciados e saudáveis.
- ✅ Migration inicial aplicada e banco confirmado sincronizado.
- ✅ Seed aplicado com administrador, roles, serviços e posto inicial.
- ✅ API, Swagger e frontend respondendo em localhost.
- ✅ Typecheck, lint e build de produção concluídos sem erros.
- Pendente: bateria automatizada de testes de integração/E2E para autenticação, permissões, transições de estado, reservas concorrentes e isolamento de documentos.

### P1: preparar operação real

- Trocar a confirmação RUPE simulada por integração institucional de pagamento e definir reconciliação/idempotência de notificações de pagamento.
- Substituir armazenamento local `.local-storage` por armazenamento privado durável (S3 compatível ou equivalente), com gestão de chaves, políticas de retenção, backup e URLs de transferência controlados.
- Configurar SMTP real; integrar SMS apenas com gateway aprovado.
- Definir autorização de técnicos/gestores por posto. Actualmente os guards validam roles, mas não existe modelo explícito de atribuição de utilizador a posto.
- Rever política de cancelamento, janelas de antecedência, no-show, reabertura de pedido e autorização para alterar estados.
- Rever índices e consultas com volumes realistas; adicionar paginação/cursor nas listas que hoje têm limite fixo.
- Definir rotina de backups PostgreSQL, retenção, teste periódico de restauro, monitorização e alertas.

### P2: qualidade e acabamento

- Testes end-to-end dos fluxos utente e backoffice em desktop e mobile.
- Validar acessibilidade, formatos oficiais de NIF/telefone, textos institucionais e regras de emolumentos com SME.
- Configurar CI para lint, typecheck, testes, Prisma validate/migrate e build.
- Rever gestão de segredos, TLS, CORS, cookies, protecção CSRF, logs sem PII e política de dados pessoais antes do deploy.
- Criar manual operacional para técnicos, gestores e administradores.

## Decisões e limitações conhecidas

- RUPE é explicitamente de demonstração; não representa uma transacção financeira real.
- Upload local serve apenas para desenvolvimento e não deve ser tratado como storage de produção.
- SMTP não configurado torna recuperação por email indisponível.
- O estado aqui descrito inclui validações de build e estáticas. As dependências estão instaladas, mas Docker/PostgreSQL não foram disponibilizados nesta sessão; nenhum fluxo ponta a ponta foi certificado nesta máquina.

## Registo da revisão de 28 de Novembro de 2026

- `docker compose --env-file .env.example config --quiet`: sucesso.
- `prisma validate`, typecheck da API/web, lint recursivo e build de produção: sucesso.
- Chave AES-256 local configurada em `.env`; o valor não é registado neste documento.
- `pnpm infra:up`: bloqueado porque o daemon Docker Desktop não está activo.
- A migration inicial existe, mas banco, seed e fluxos ponta a ponta não puderam ser validados nesta sessão.

## Revisão de 25 de Novembro de 2026

- Dependências do workspace instaladas com sucesso.
- Typecheck do frontend e da API concluído sem erros.
- Lint recursivo concluído sem erros ou avisos no código fonte.
- Schema Prisma validado com sucesso.
- Build de produção da API e do frontend concluído com sucesso.
- Adicionado menu móvel com opção de terminar sessão.
- Adicionada página institucional de erro 404.
- Adicionada opção de marcar todas as notificações como lidas.
- Docker Desktop não iniciou nesta máquina; migração inicial e testes ponta a ponta continuam dependentes da disponibilização do PostgreSQL/Redis.

## Revisão integrada de 5 de Dezembro de 2026

- Docker Desktop recuperado e Docker Engine respondendo.
- PostgreSQL 16 saudável na porta local `55432`.
- Redis 7 saudável na porta `6379`.
- pgAdmin disponível em `http://localhost:5050` e respondeu HTTP `200`.
- Migration inicial aplicada; `prisma migrate dev` confirmou que o banco está sincronizado.
- Seed aplicado com serviços iniciais, posto central de Luanda e administrador configurado.
- API disponível em `http://localhost:4000`; `/api/v1/health` respondeu HTTP `200` com `{ status: "ok" }`.
- Login do administrador validado contra o PostgreSQL.
- Swagger disponível em `http://localhost:4000/docs` e respondeu HTTP `200`.
- Frontend disponível em `http://localhost:3000/login` e respondeu HTTP `200`.
- Typecheck recursivo concluído sem erros.
- Lint recursivo concluído sem erros ou avisos no código fonte.
- Build de produção da API e das 21 rotas do frontend concluído com sucesso.
- Corrigida a tipagem dos uploads multipart, substituindo o namespace global indisponível `Express.Multer.File` por um tipo explícito do armazenamento de documentos.

## Testes operacionais locais

- `corepack pnpm test:smoke` valida health, login administrativo, utilizadores, serviços e postos.
- `corepack pnpm db:backup` cria um dump PostgreSQL comprimido na pasta `backups/`.
- Backups locais não substituem uma política institucional com retaguarda externa e teste periódico de restauro.
