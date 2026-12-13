# Beira Mar BC — CRM

Sistema para corretores e gerente da imobiliária **Beira Mar BC**.  
Login real (e-mail + senha), banco compartilhado **Cloudflare D1**, imóveis, leads, agenda e apresentação rastreável.

## Papéis

| Papel | O que vê |
|---|---|
| **Gerente** | Tudo: catálogo de imóveis, leads e agenda de **cada corretor** (filtro “Ver CRM de”) |
| **Corretor** | Catálogo de imóveis (todos); **só** os próprios leads e a própria agenda |
| **Cliente** (`/p/...`) | Apresentação pública, **sem login** |

Corretor entra só pelo **convite do admin** (`/admin/corretor/novo` → link `/acesso/...`). Cadastro público de corretor está fechado. A conta de **Gerente** é criada no primeiro `/admin/cadastro` (só enquanto ainda não existe admin) ou com as variáveis de ambiente (veja abaixo).

## Como rodar no computador

1. Instale o [Node.js](https://nodejs.org/) (versão 20 ou mais nova).
2. `npm install`
3. `npm run dev` — só o front (a API D1 não sobe assim).
4. Para front + API + D1 local:

```bash
npm run db:migrate:local
npm run preview:cf
```

## Publicar na Cloudflare (Pages + D1)

### 1) Conectar o Git (se ainda não conectou)

1. Abra [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Autorize o GitHub e escolha **`beiramarbc/crm1`**.
4. Configure:
   - **Production branch:** `main`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. **Save and Deploy**.

### 2) Criar o banco D1

1. No Dashboard: **Workers & Pages** → **D1** → **Create database**.
2. Nome: **`beiramar-crm`** → Create.
3. Abra o banco → copie o **Database ID** (UUID).
4. No repositório, cole esse UUID em `wrangler.toml` no campo `database_id` (e faça merge/deploy), **ou** siga o bind só pelo Dashboard (passo 3).

### 3) Ligar o D1 no projeto Pages

1. **Workers & Pages** → projeto **`beiramar-crm`** (ou o nome do Pages).
2. **Settings** → **Bindings** (ou Functions → D1 database bindings).
3. **Add binding**:
   - Variable name / Binding: **`DB`**
   - D1 database: **`beiramar-crm`**
4. Salve.

### 4) Rodar a migration (tabelas + imóveis de exemplo)

No computador (com Wrangler logado na conta Cloudflare):

```bash
npx wrangler d1 migrations apply beiramar-crm --remote
```

Ou no Dashboard: D1 → `beiramar-crm` → **Console** e cole o SQL de `migrations/0001_init.sql`.

### 5) Senha do Gerente (segredo — não cole no chat)

1. Pages → seu projeto → **Settings** → **Environment variables**.
2. **Add variable** (Production):
   - `GERENTE_EMAIL` = `maicon@beiramarbc.com.br` (ou o e-mail do Maicon)
   - `GERENTE_PASSWORD` = a senha que ele escolher → marque como **Encrypt** / Secret
3. Salve e faça um **Retry deployment** / novo deploy.
4. Entre no site em **/login** com esse e-mail e senha (papel **Gerente**).

Corretores: o admin cadastra em **/admin/corretor/novo** e envia o link **/acesso/...** (login + senha definidos pelo admin).

## Rotas do app

| Endereço | Tela |
|---|---|
| `/login` | Entrar (Gerente ou Corretor) |
| `/cadastro` | Cadastro aberto desativado (use o convite do admin) |
| `/imoveis` | Home de imóveis |
| `/imoveis/novo` | Cadastrar imóvel |
| `/imoveis/:id` | Ficha do imóvel |
| `/imoveis/:id/apresentacao` | Enviar apresentação rastreável |
| `/inicio` | Quadro de clientes / Leads |
| `/inicio/novo` | Cadastro rápido de lead |
| `/agenda` | Agenda / próximo contato |
| `/p/:token` | Visão do cliente (**sem login**) |
