# Cria Gueto Cria

Site da editora: HTML, CSS e JavaScript puros, com o acervo no Supabase.
O site abre direto no navegador (basta abrir `index.html`); o build só prepara a versão publicada.

## Publicar (Netlify ou Vercel)

Conecte o repositório. As configurações já estão em `netlify.toml` / `vercel.json`:

- comando de build: `npm run build`
- pasta publicada: `dist`
- endereço oficial: `https://www.criaguetocria.com.br` (constante `DOMINIO` em `scripts/build.mjs`).
  Para publicar em outro endereço, defina a variável `SITE_URL` na hospedagem.

O build (`scripts/build.mjs`):

- escreve no HTML o cabeçalho, o rodapé, os livros e os editais (para buscadores e IAs que não rodam JavaScript);
- coloca inline o CSS da primeira tela;
- gera canonical, Open Graph, dados estruturados (JSON-LD), `sitemap.xml`, `robots.txt` e `llms.txt`.

### Manter os buscadores em dia quando a redação publica

O conteúdo escrito no HTML é o do momento do build. Para refazer o build sozinho a cada livro ou edital salvo:

1. Netlify: *Site configuration > Build & deploy > Build hooks > Add build hook*. Copie a URL.
2. Supabase: *Database > Webhooks > Create a new hook*, nas tabelas `books`, `contests` e `settings`,
   eventos insert/update/delete, método POST, colando a URL do passo 1.

(Na Vercel: *Settings > Git > Deploy Hooks*.) Quem visita o site sempre vê os dados ao vivo, com ou sem isso.

## Trocar uma foto

1. Coloque o original (em alta) em `assets/originais/`, com o mesmo nome do arquivo antigo.
2. Rode `npm install` (só na primeira vez) e `npm run imagens`.

Isso gera as versões WebP em `assets/img/`, em várias larguras. O build também as regenera se esquecer.

## Anúncios e medição

Preencha os IDs em `js/config.js` (`analytics`): GA4 (em uso, direto: `G-VEWG8FV15P`), Google Ads (e os rótulos
de conversão) e Pixel da Meta. Os scripts só carregam depois que a visitante aceita o aviso de cookies.
Não cole códigos do Google nas páginas: o `js/analytics.js` já faz isso, depois do consentimento.

### Opcional: trocar para o Google Tag Manager

Preencha `gtm` no `js/config.js`, deixe `ga4` vazio e configure o GA4 dentro do contêiner:

1. **Tag do Google**: ID `G-…` do GA4, acionador *Initialization - All Pages*. Ela já conta as visualizações de página.
2. **Variáveis** (*Variável da camada de dados*), uma para cada nome: `livro`, `autora`, `linha`, `genero`, `origem`,
   `canal`, `local`, `concurso`.
3. **Acionador** *Evento personalizado*, nome `view_item|ler_livro|clique_contato|view_regulation`, com
   "Usar correspondência de regex" marcado.
4. **Tag Evento do Google Analytics: GA4**: nome do evento `{{Event}}`, acionador do passo 3, um parâmetro de evento
   para cada variável do passo 2 (ex.: parâmetro `livro`, valor `{{livro}}`) e, em *Mais configurações > E-commerce*,
   "Enviar dados de e-commerce" pela camada de dados.
5. Teste em *Visualizar* (Tag Assistant), aceite os cookies no site e clique num livro e num canal. Depois, *Enviar* para publicar.

Eventos enviados ao GA4 (lista completa no topo de `js/analytics.js`):

| Evento | Quando | Parâmetros |
|---|---|---|
| `view_item` | abre a ficha de um livro | `livro`, `autora`, `linha`, `genero`, `origem` (destaques, biblioteca, link_direto) |
| `ler_livro` | clica em "Ler na biblioteca" | `livro`, `autora`, `linha`, `genero` |
| `clique_contato` | clica em qualquer canal | `canal` (email, whatsapp, instagram, facebook, youtube), `local` (cabecalho, rodape, botao_flutuante, pagina_contato, ficha_livro, regulamento), `livro` quando vem da ficha |
| `view_regulation` | abre um regulamento | `concurso` |

No GA4, em *Administrador > Definições personalizadas > Criar dimensões personalizadas* (escopo **Evento**),
cadastre `livro`, `autora`, `linha`, `genero`, `origem`, `canal`, `local` e `concurso`, com esses nomes exatos.
Sem isso os eventos são contados, mas os detalhes não aparecem nos relatórios. Os livros também saem como
itens (`items`), que aparecem sem cadastro em *Relatórios > Monetização > Compras de e-commerce* (coluna "Itens visualizados").
Em *Administrador > Eventos-chave*, marque `clique_contato` e `ler_livro`.

### Google Search Console

Melhor opção: propriedade **Domínio** (`criaguetocria.com.br`), verificada por um registro TXT no DNS do Registro.br.
Alternativa: propriedade **Prefixo do URL** (`https://www.criaguetocria.com.br/`) pela "Tag HTML": cole o código em
`searchConsole` no `js/config.js` e publique. Depois, em *Sitemaps*, envie `sitemap.xml`.

Links úteis para campanhas:

- `biblioteca.html?livro=ID`: abre direto a ficha de um livro;
- `biblioteca.html?q=termo`: abre a biblioteca já buscando.

## Rodar o build localmente

```
npm install
npm run build
npx serve dist
```
