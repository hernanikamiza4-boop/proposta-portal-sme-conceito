# Proposta de Sistema Web / Portal – SME (Projeto Conceitual)

> **⚠️ DISCLAIMER — PROJECTO INDEPENDENTE E CONCEPTUAL**
>
> Este projecto foi desenvolvido de forma independente para apresentação de uma proposta tecnológica. **Não é um site oficial do Serviço de Migração e Estrangeiros (SME) nem do Governo de Angola**, não é afiliado, autorizado, mantido ou endossado por essas entidades e não realiza serviços públicos reais. Não introduza dados pessoais, documentos ou informação verdadeira neste protótipo.

## Apresentação

Protótipo de portal web para demonstrar, em contexto de portfólio e proposta conceptual, possíveis fluxos de pedidos, agendamentos, notificações e gestão de atendimento. Qualquer integração institucional, validação jurídica, operacional ou de segurança dependeria de aprovação e implementação próprias.

## Tecnologias detectadas

Identificadas nos manifests do projecto:

- TypeScript, Node.js e pnpm
- Next.js 15 e React 19
- NestJS 10
- Prisma ORM 7 e PostgreSQL
- Redis 7 e BullMQ
- Tailwind CSS 3
- Docker Compose
- TanStack Query, Zustand, React Hook Form e Zod
- JWT e bcrypt para autenticação e hash de palavras-passe

## Funcionalidades demonstrativas

- Registo e autenticação de contas de demonstração
- Consulta de pedidos, filas, notificações e agendamentos
- Área administrativa conceptual
- Recuperação de palavra-passe por SMTP; em desenvolvimento local, pode apresentar um link de redefinição no próprio ecrã
- Confirmação de pagamento simulada, sem ligação a prestadores de pagamento

## Executar localmente

### Requisitos

- Node.js 20.19 ou superior
- pnpm 9
- Docker Desktop com Docker Compose

### Preparação

1. Copie `.env.example` para `.env` e substitua os valores locais. Não publique o `.env`.
2. Execute `corepack pnpm install`.
3. Gere uma chave local para `DOCUMENT_STORAGE_ENCRYPTION_KEY` com `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
4. Execute `corepack pnpm infra:up` para iniciar PostgreSQL, Redis e pgAdmin.
5. Execute `corepack pnpm db:generate` e `corepack pnpm db:migrate`.
6. Preencha as variáveis `SEED_ADMIN_*` com dados fictícios e execute `corepack pnpm db:seed` para criar dados de demonstração.
7. Execute `corepack pnpm dev` para iniciar a API e o frontend.

Com os valores do exemplo, o frontend fica em `http://localhost:3000`, a API em `http://localhost:4000` e o Swagger em `http://localhost:4000/docs`. O PostgreSQL fica em `127.0.0.1:55432` e o pgAdmin em `http://localhost:5050`.

## Segurança e limitações

- Use exclusivamente dados fictícios. Não inclua dados pessoais, documentos, credenciais ou dumps de bases no repositório.
- `.env`, armazenamento local e backups estão excluídos pelo `.gitignore`; confirme sempre os ficheiros staged antes de publicar.
- A recuperação local sem SMTP só está disponível em desenvolvimento com `WEB_ORIGIN` apontado para `localhost` ou `127.0.0.1`. Para produção é necessário configurar SMTP e rever toda a segurança operacional.
- Os pagamentos são simulados. Este projecto não está pronto para processar pedidos oficiais ou dados reais.
- Consulte [docs/database/README.md](docs/database/README.md) para detalhes do schema e das migrations.

## Direitos de autor

O código original e o design deste projecto pertencem a **Hernâni Meireles Maria Camisa**. Todos os direitos reservados. A cópia, modificação, distribuição, engenharia reversa ou uso comercial dependem de autorização prévia e por escrito do autor. Consulte o ficheiro [LICENSE](LICENSE). As dependências de terceiros mantêm as respectivas licenças.

## Contacto

- **Nome:** Hernâni Meireles Maria Camisa
- **WhatsApp:** [+244 956 606 956](https://wa.me/244956606956)
- **Facebook:** Meire Lles
- **Instagram:** [@hernanimeirelles16007](https://www.instagram.com/hernanimeirelles16007/)
