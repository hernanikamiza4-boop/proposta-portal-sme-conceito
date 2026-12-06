# Base de dados PostgreSQL

## Preparar a base no PgAdmin 4

O PgAdmin 4 é apenas um cliente de administração; a API liga-se directamente ao servidor PostgreSQL. Crie uma base de dados vazia e um utilizador com permissões para criar tabelas, tipos, índices e chaves estrangeiras no schema `public` (ou use um utilizador proprietário da base).

O schema esperado pela aplicação está definido em `apps/api/prisma/schema.prisma` e nas migrations de `apps/api/prisma/migrations/`. Não cole nem execute essas migrations manualmente no PgAdmin se for depois usar `prisma migrate`: isso deixaria o histórico de migrations do Prisma dessincronizado. Depois de criar a base vazia, deixe o Prisma criar e versionar as tabelas.

## Configurar a ligação

Na raiz do projecto, copie `.env.example` para `.env` e preencha `DATABASE_URL`:

```text
DATABASE_URL=postgresql://UTILIZADOR:SENHA@HOST:PORTA/BASE?schema=public
```

Use `localhost` se a API e o PostgreSQL estiverem na mesma máquina. Use o endereço acessível pela máquina onde a API corre se o PostgreSQL estiver noutro servidor. Caracteres especiais na senha têm de estar codificados para URL. O `.env` é ignorado pelo Git; não publique nem envie a senha.

## Aplicar o schema

Na raiz do projecto, com o PostgreSQL acessível e `DATABASE_URL` configurada:

```powershell
corepack pnpm db:generate
corepack pnpm db:migrate
```

`db:migrate` é para desenvolvimento e aplica as migrations versionadas. Em produção, aplique apenas migrations já versionadas com `corepack pnpm --filter @sme/api prisma:deploy`.

Se o SQL já tiver sido executado manualmente no PgAdmin, pare antes de executar migrations: primeiro é necessário confirmar que o schema corresponde exactamente às migrations e alinhar o histórico do Prisma. Não use `migrate reset`, pois esse comando pode apagar dados.

## Dados necessários para ligar a API

Quando a base estiver pronta, a ligação necessita do host, porta, nome da base, utilizador, senha e indicação se o servidor exige SSL. Não é necessário partilhar a senha na conversa; basta configurar o `.env` localmente. Depois, a ligação pode ser verificada com `corepack pnpm --filter @sme/api exec prisma migrate status`.