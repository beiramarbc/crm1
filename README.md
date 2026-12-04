# Beira Mar BC — CRM

Sistema simples para corretores da imobiliária **Beira Mar BC**.  
Telas de **Login**, **Imóveis**, **Leads** (quadro) e cadastro rápido de cliente.

## Como rodar no computador

1. Instale o [Node.js](https://nodejs.org/) (versão 20 ou mais nova).
2. Abra a pasta do projeto no terminal.
3. Rode:

```bash
npm install
npm run dev
```

4. Abra o endereço que aparecer (geralmente `http://localhost:5173`).

Para gerar a versão de publicação:

```bash
npm run build
```

Os arquivos finais ficam na pasta `dist`.

## Publicar na Cloudflare (automático)

Quando o site estiver ligado à Cloudflare Pages, **cada atualização na branch `main`** sobe sozinha para a internet.

### O que o Maicon precisa fazer uma vez (no navegador)

1. Entre em [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. No menu, abra **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Autorize a conta GitHub da Beira Mar BC (se pedir).
4. Escolha o repositório **`beiramarbc/crm1`**.
5. Configure assim:
   - **Production branch:** `main`
   - **Framework preset:** Vite (ou None)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
6. Clique em **Save and Deploy**.

Pronto. Depois disso, não precisa publicar na mão: merge/push na `main` já atualiza o site.

Arquivos de apoio no projeto: `wrangler.toml` e `public/_redirects` (para as rotas do app funcionarem).

## Rotas do app

| Endereço          | Tela                                          |
|-------------------|-----------------------------------------------|
| `/login`          | Entrar                                        |
| `/cadastro`       | Cadastrar                                     |
| `/imoveis`        | Home de imóveis (após entrar)                 |
| `/imoveis/novo`   | Placeholder de novo imóvel                    |
| `/inicio`         | Quadro de clientes / Leads (Kanban)           |
| `/inicio/novo`    | Cadastro rápido de novo cliente               |

Na barra de baixo: **Imóveis** fica na home de imóveis; **Leads** abre o quadro de clientes.

A autenticação de agora é só no navegador (teste). Depois ligamos a um backend de verdade.
