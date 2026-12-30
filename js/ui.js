(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // O WhatsApp da casa é um canal (só avisos, não recebe mensagens): conversas vão por e-mail.
  function mailLink(email, subject) {
    return "mailto:" + String(email || "").trim() + (subject ? "?subject=" + encodeURIComponent(subject) : "");
  }

  function headerHTML(page, s) {
    return `
      <div class="topbar">
        <span class="topbar-handle">${escapeHtml(s.instagramHandle)}</span>
        <span class="topbar-line"></span>
        <span>Editora · ${escapeHtml(s.city)}</span>
      </div>
      <header class="site-header">
        <a class="brand" href="index.html" title="Início">
          <img class="brand-logo" src="assets/img/logo-cria-gueto-cria.webp" alt="Cria Gueto Cria, editora" width="481" height="480" />
        </a>
        <button class="nav-toggle" aria-label="Abrir menu" aria-expanded="false">
          <span></span><span></span>
        </button>
        <nav class="nav">
          <a href="index.html" class="${page === "home" ? "is-active" : ""}">Início</a>
          <a href="biblioteca.html" class="${page === "biblioteca" ? "is-active" : ""}">Biblioteca</a>
          <a href="concursos.html" class="${page === "concursos" ? "is-active" : ""}">Concursos</a>
          <a href="textos.html" class="${page === "textos" ? "is-active" : ""}">Textos</a>
          <a href="sobre.html" class="${page === "sobre" ? "is-active" : ""}">A editora</a>
          <a href="contato.html" class="${page === "contato" ? "is-active" : ""}">Contato</a>
        </nav>
        <a class="header-cta" href="${escapeHtml(s.whatsappChannel)}" target="_blank" rel="noopener" title="Seguir o canal no WhatsApp">WhatsApp</a>
      </header>`;
  }

  function footerHTML(s) {
    return `
      <footer class="site-footer">
        <div class="footer-grid">
          <div>
            <p class="footer-brand">Cria Gueto Cria</p>
            <p class="footer-tag">${escapeHtml(s.tagline)}</p>
          </div>
          <div>
            <p class="footer-k">Casa</p>
            <a href="biblioteca.html">Biblioteca digital</a>
            <a href="concursos.html">Regulamentos</a>
            <a href="textos.html">Textos e opinião</a>
            <a href="sobre.html">Manifesto</a>
            <a href="admin.html">Área da editora</a>
          </div>
          <div>
            <p class="footer-k">Redes</p>
            <a href="${escapeHtml(s.instagram)}" target="_blank" rel="noopener">Instagram ${escapeHtml(s.instagramHandle)}</a>
            ${s.facebook ? `<a href="${escapeHtml(s.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ""}
            <a href="${escapeHtml(s.youtube)}" target="_blank" rel="noopener">YouTube</a>
            <a href="${escapeHtml(s.whatsappChannel)}" target="_blank" rel="noopener">Canal no WhatsApp</a>
            <a href="${escapeHtml(mailLink(s.email))}">${escapeHtml(s.email)}</a>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} Cria Gueto Cria. Todos os direitos das autoras.</span>
          <span>Publicar é território.</span>
        </div>
      </footer>
      <a class="wa-float" href="${escapeHtml(s.whatsappChannel)}" target="_blank" rel="noopener" aria-label="Seguir o canal no WhatsApp" title="Seguir o canal no WhatsApp">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.15 6.4 2.15 11.84c0 1.74.46 3.44 1.34 4.94L2 22l5.37-1.4a10 10 0 0 0 4.67 1.18h.01c5.46 0 9.89-4.4 9.89-9.84C21.94 6.4 17.5 2 12.04 2Zm5.76 14.16c-.24.68-1.4 1.26-1.93 1.34-.5.08-1.12.14-1.8-.11-.41-.16-.94-.3-1.62-.6-2.85-1.23-4.7-4.1-4.84-4.3-.14-.18-1.16-1.54-1.16-2.94 0-1.4.74-2.08 1-2.36.24-.26.54-.34.72-.34h.52c.16 0 .4-.06.62.48.24.56.8 1.94.86 2.08.08.14.12.3.02.48-.1.18-.14.3-.28.46-.14.16-.3.36-.42.48-.14.14-.28.28-.12.54.16.26.7 1.16 1.5 1.88 1.04.92 1.9 1.2 2.18 1.34.26.14.42.12.58-.06.16-.18.68-.8.86-1.08.18-.26.36-.22.6-.12.26.08 1.64.78 1.92.92.28.14.46.22.52.34.08.12.08.7-.16 1.38Z"/></svg>
      </a>`;
  }

  // Cabeçalho e rodapé. O build já deixa os dois no HTML (para buscadores e IAs que não rodam
  // JavaScript); aqui eles são refeitos com os dados ao vivo, sem duplicar o rodapé.
  function mountChrome(page) {
    const s = CGC.settings();
    const mount = $("#site-chrome");
    if (mount) {
      mount.innerHTML = headerHTML(page, s);
      $$(".site-footer, .wa-float").forEach((el) => el.remove());
      document.body.insertAdjacentHTML("beforeend", footerHTML(s));
    }
    const toggle = $(".nav-toggle");
    const nav = $(".nav");
    if (toggle && nav) {
      toggle.addEventListener("click", () => {
        const open = nav.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(open));
      });
    }
    const total = CGC.books().length;
    $$("[data-book-count]").forEach((el) => (el.textContent = total));
    document.documentElement.style.setProperty("--ig", s.instagramHandle);
  }

  // Faixa infinita: clona o grupo até cobrir a tela e rola exatamente a largura de um grupo,
  // para emendar sem salto. Velocidade constante (px por segundo) em qualquer largura de tela.
  function marquee(root, speed = 45) {
    const track = root && $(".lines-track", root);
    const group = track && $(".lines-group", track);
    if (!group) return;
    function build() {
      $$("[data-clone]", track).forEach((el) => el.remove());
      const w = group.getBoundingClientRect().width;
      if (!w) return;
      for (let i = Math.ceil(root.clientWidth / w); i >= 0; i--) {
        const copy = group.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        copy.setAttribute("data-clone", "");
        track.appendChild(copy);
      }
      track.style.setProperty("--loop", w + "px");
      track.style.setProperty("--dur", w / speed + "s");
    }
    build();
    if (document.fonts) document.fonts.ready.then(build); // a largura muda quando a fonte carrega
    let timer;
    window.addEventListener("resize", () => {
      clearTimeout(timer);
      timer = setTimeout(build, 200);
    });
  }

  function coverStyle(book, i = 0) {
    const hues = [8, 18, 28, 350, 205, 32, 12, 22];
    const h = hues[(book.title.length + (book.year || 0) + i) % hues.length];
    return `--h:${h}`;
  }

  // Imagem da capa por cima da capa desenhada; se não carregar, some e fica a desenhada.
  // width: largura da miniatura pedida ao Drive (cards ~ 240px na tela, ficha ~ 380px; o dobro para telas retina).
  function coverImg(book, width = 480) {
    const src = CGC.coverImage(book.coverUrl, width);
    if (!src) return "";
    return `<img class="book-cover-img" src="${escapeHtml(src)}" alt="Capa de ${escapeHtml(book.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('has-image');this.remove()" />`;
  }

  function coverClass(book, extra = "") {
    return "book-cover" + extra + (book.coverUrl ? " has-image" : "");
  }

  function bookCard(book, i) {
    return `
      <article class="book-card" style="${coverStyle(book, i)}" data-id="${book.id}">
        <div class="${coverClass(book)}">
          ${coverImg(book)}
          <span class="book-cover-kicker">Cria Gueto Cria</span>
          <h3>${escapeHtml(book.title)}</h3>
          <p>${escapeHtml(book.author)}</p>
          <span class="book-cover-meta">${book.year} · ${escapeHtml(canonicalGenre(book.genre))}</span>
        </div>
        <div class="book-meta">
          <span>${escapeHtml(canonicalGenre(book.genre))}</span>
          <span>${book.pages} pág.</span>
        </div>
      </article>`;
  }

  // Gêneros da editora: os botões de filtro da biblioteca, nesta ordem, e a lista do formulário de livros.
  const GENRES = ["Poesia", "Conto", "Crônica", "Romance", "Literatura Infantojuvenil"];

  // Chave de comparação de gênero: sem maiúsculas, acentos, hífens, plural nem "Literatura" na frente.
  // Assim "Contos" cai em "Conto" e "Infanto-juvenil" em "Literatura Infantojuvenil".
  function genreKey(genre) {
    return fold(genre).replace(/^literatura\s+/, "").replace(/[\s-]+/g, "").replace(/s$/, "");
  }

  // Gênero da lista oficial que corresponde a este (ou ele mesmo, se não houver).
  function canonicalGenre(genre) {
    return GENRES.find((g) => genreKey(g) === genreKey(genre)) || genre;
  }

  // Botões de filtro da biblioteca: "Todos" e um por gênero da lista oficial (mesmo os ainda sem livros).
  // Livros de outros gêneros aparecem em "Todos" e na busca.
  function genreChips(books, active = "all") {
    const chip = (value, label) =>
      `<button class="chip${value === active ? " is-on" : ""}" data-f="${escapeHtml(value)}">${escapeHtml(label)}</button>`;
    return [chip("all", "Todos"), ...GENRES.map((g) => chip(g, g))].join("");
  }

  // Para comparar e buscar sem diferença de maiúsculas e acentos ("memoria" acha "Memória").
  function fold(text) {
    return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  }

  // Card de edital. "full" é a versão da página de concursos (com data de publicação).
  function contestCard(c, full = false) {
    const meta = full
      ? `${escapeHtml(c.category)} · publicado ${formatDate(c.publishedAt)} · prazo ${formatDate(c.deadline)}`
      : `${escapeHtml(c.category)} · ${formatDate(c.deadline)}`;
    const btn = full ? `<a class="btn btn-solid" href="concurso.html?id=${encodeURIComponent(c.id)}">Abrir regulamento</a>`
      : `<a class="btn btn-ghost dark" href="concurso.html?id=${encodeURIComponent(c.id)}">Ler regulamento</a>`;
    return `
        <article class="contest-card">
          <span class="pill">${statusLabel(CGC.statusOf(c))}</span>
          <h3>${escapeHtml(c.title)}</h3>
          <p>${escapeHtml(c.excerpt)}</p>
          <p class="meta">${meta}</p>
          <p>${btn}</p>
        </article>`;
  }

  function contactCards(s) {
    return `
        <a class="contact-card is-wide" href="${escapeHtml(mailLink(s.email, "Contato pelo site"))}">
          <p class="eyebrow">Conversa</p>
          <h3>E-mail</h3>
          <p>${escapeHtml(s.email)}</p>
          <p>Originais, pedidos do acervo, imprensa e dúvidas sobre os concursos.</p>
        </a>
        <a class="contact-card" href="${escapeHtml(s.whatsappChannel)}" target="_blank" rel="noopener">
          <p class="eyebrow">Canal</p>
          <h3>WhatsApp</h3>
          <p>Canal da Cria Gueto Cria</p>
          <p>Avisos de lançamentos, editais e eventos.</p>
        </a>
        <a class="contact-card" href="${escapeHtml(s.instagram)}" target="_blank" rel="noopener">
          <p class="eyebrow">Rede</p>
          <h3>Instagram</h3>
          <p>${escapeHtml(s.instagramHandle)}</p>
          <p>Bastidores, lançamentos e lives da casa.</p>
        </a>${s.facebook ? `
        <a class="contact-card" href="${escapeHtml(s.facebook)}" target="_blank" rel="noopener">
          <p class="eyebrow">Comunidade</p>
          <h3>Facebook</h3>
          <p>Cria Gueto Cria</p>
          <p>Novidades, eventos e chamadas da casa.</p>
        </a>` : ""}
        <a class="contact-card" href="${escapeHtml(s.youtube)}" target="_blank" rel="noopener">
          <p class="eyebrow">Vídeo</p>
          <h3>YouTube</h3>
          <p>Canal da editora</p>
          <p>Leituras, mesas e o making-of dos livros.</p>
        </a>`;
  }

  // ------------------------------------------------------------ textos

  function postUrl(p) {
    return "texto.html?id=" + encodeURIComponent(p.id);
  }

  // Resumo do texto: o escrito pela redação ou, se ficou vazio, o começo do próprio texto.
  // Só com regex (sem DOM), para funcionar também no build.
  function postExcerpt(p, max = 220) {
    if (p.excerpt) return p.excerpt;
    const text = String(p.body || "")
      .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, " ")
      .replace(/<\/(p|h2|h3|li|blockquote)>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
    return text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, "") + "…";
  }

  // Card da lista de textos. O título é o link; o card inteiro fica clicável pelo CSS (.post-card h3 a::after).
  function postCard(p) {
    const excerpt = postExcerpt(p);
    const meta = [p.author, p.publishedAt ? formatDate(p.publishedAt) : ""].filter(Boolean).map(escapeHtml).join(" · ");
    const img = p.coverUrl
      ? `<div class="post-card-img"><img src="${escapeHtml(CGC.coverImage(p.coverUrl, 900))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.remove()" /></div>`
      : "";
    return `
        <article class="post-card" data-kind="${escapeHtml(p.kind)}">
          ${img}
          <div class="post-card-body">
            <span class="pill">${escapeHtml(p.kind)}</span>
            <h3><a href="${postUrl(p)}">${escapeHtml(p.title)}</a></h3>
            ${excerpt ? `<p>${escapeHtml(excerpt)}</p>` : ""}
            <p class="meta">${meta}</p>
          </div>
        </article>`;
  }

  // Quadro "Publicado originalmente em", no fim do texto.
  function postSource(p) {
    if (!p.source && !p.sourceUrl) return "";
    const link = /^https?:\/\//i.test(p.sourceUrl || "")
      ? `<p><a href="${escapeHtml(p.sourceUrl)}" target="_blank" rel="noopener">Ver a publicação original</a></p>`
      : "";
    return `
        <aside class="post-source">
          <p class="post-source-label">Publicado originalmente em</p>
          ${p.source ? `<p>${escapeHtml(p.source)}</p>` : ""}
          ${link}
        </aside>`;
  }

  // Limpa o HTML dos textos: fica só o que o editor oferece (parágrafo, subtítulo, negrito, itálico,
  // citação, lista, link, imagem com legenda). Serve para colar do Word/Google Docs sem trazer fontes,
  // cores e tamanhos, e para nunca deixar script entrar na página. Só roda no navegador (usa DOMParser).
  const DROP_TAGS = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "HEAD", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "NOSCRIPT", "TEMPLATE", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "VIDEO", "AUDIO", "CANVAS"]);
  const TOP_BLOCKS = new Set(["P", "H2", "H3", "BLOCKQUOTE", "UL", "OL", "FIGURE", "HR"]);

  function safeHref(href) {
    href = String(href || "").trim();
    if (/^(https?:\/\/|mailto:)/i.test(href)) return href;
    if (/^[\w./?=&%#-]+$/.test(href) && !href.includes(":")) return href; // link para outra página do site
    return "";
  }

  function cleanNode(n, doc) {
    if (n.nodeType === 3) return doc.createTextNode(n.nodeValue);
    if (n.nodeType !== 1) return null; // comentários (o Word manda vários)
    const tag = n.tagName.toUpperCase();
    if (DROP_TAGS.has(tag)) return null;
    const style = (n.getAttribute("style") || "").toLowerCase().replace(/\s+/g, "");
    const kids = () => {
      const frag = doc.createDocumentFragment();
      n.childNodes.forEach((c) => {
        const out = cleanNode(c, doc);
        if (out) frag.appendChild(out);
      });
      return frag;
    };
    const make = (name, attrs = {}, inner = kids()) => {
      const el = doc.createElement(name);
      Object.keys(attrs).forEach((k) => attrs[k] && el.setAttribute(k, attrs[k]));
      el.appendChild(inner);
      return el;
    };
    const bold = /font-weight:(bold|[6-9]00)/.test(style);
    const notBold = /font-weight:(normal|[1-5]00)/.test(style);
    const italic = /font-style:italic/.test(style);
    switch (tag) {
      case "P":
        return make("p");
      case "DIV":
        return n.querySelector("p,div,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,figure,table") ? kids() : make("p");
      case "H1":
      case "H2":
        return make("h2");
      case "H3":
      case "H4":
      case "H5":
      case "H6":
        return make("h3");
      case "BLOCKQUOTE":
      case "UL":
      case "OL":
      case "LI":
      case "FIGURE":
      case "FIGCAPTION":
        return make(tag.toLowerCase());
      case "B":
      case "STRONG": // o Google Docs embrulha tudo num <b style="font-weight:normal">
        return notBold ? kids() : make("strong");
      case "I":
      case "EM":
      case "CITE":
        return /font-style:normal/.test(style) ? kids() : make("em");
      case "A": {
        const href = safeHref(n.getAttribute("href"));
        if (!href) return kids();
        const external = /^https?:/i.test(href);
        return make("a", { href, target: external ? "_blank" : "", rel: external ? "noopener" : "" });
      }
      case "IMG": {
        const src = String(n.getAttribute("src") || "").trim();
        // https ou imagem do próprio site. Imagens coladas do Word vêm como arquivo local (file:) e não servem.
        if (!/^https:\/\//i.test(src) && !/^[\w./-]+\.(webp|jpe?g|png|gif|avif)$/i.test(src)) return null;
        const img = doc.createElement("img");
        img.setAttribute("src", src);
        img.setAttribute("alt", n.getAttribute("alt") || "");
        img.setAttribute("loading", "lazy");
        return img;
      }
      case "BR":
        return doc.createElement("br");
      case "HR":
        return doc.createElement("hr");
      default: {
        // span/font do Word e do Google Docs: o itálico e o negrito vêm no style.
        let inner = kids();
        if (italic) inner = make("em", {}, inner);
        if (bold) inner = make("strong", {}, inner);
        return inner;
      }
    }
  }

  function cleanHtml(html) {
    if (typeof DOMParser === "undefined") return String(html || "");
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body>" + String(html || "") + "</body></html>", "text/html");
    const root = doc.createElement("div");
    doc.body.childNodes.forEach((c) => {
      const out = cleanNode(c, doc);
      if (out) root.appendChild(out);
    });
    // Texto solto no primeiro nível vira parágrafo.
    const out = doc.createElement("div");
    let para = null;
    let list = null;
    [...root.childNodes].forEach((n) => {
      if (n.nodeName === "LI") {
        // item de lista solto: junta os seguidos numa lista
        para = null;
        if (!list) list = out.appendChild(doc.createElement("ul"));
        list.appendChild(n);
        return;
      }
      if (n.nodeType === 1 || n.nodeValue.trim()) list = null;
      if (n.nodeType === 1 && TOP_BLOCKS.has(n.tagName)) {
        para = null;
        out.appendChild(n);
        return;
      }
      if (!para && ((n.nodeType === 3 && !n.nodeValue.trim()) || n.nodeName === "BR")) return;
      if (!para) {
        para = doc.createElement("p");
        out.appendChild(para);
      }
      para.appendChild(n);
    });
    // Parágrafos vazios (o Word deixa muitos) saem.
    out.querySelectorAll("p, h2, h3, li, blockquote, figcaption, strong, em").forEach((el) => {
      if (!el.textContent.replace(/ /g, " ").trim() && !el.querySelector("img")) el.remove();
    });
    return out.innerHTML;
  }

  // E-mails e endereços da web viram links (em texto já escapado).
  function linkify(s) {
    return s
      .replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`)
      .replace(/(^|[\s(>])([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g, (m, pre, mail) => `${pre}<a href="mailto:${mail}">${mail}</a>`);
  }

  // Texto comum (digitado sem formatação) em parágrafos e listas: cada linha vira um parágrafo e as linhas
  // que começam com ">", "-", "•", "*" ou "–" viram itens de lista. E-mails e links ficam clicáveis.
  function textToHtml(text) {
    let out = "";
    let inList = false;
    const close = () => {
      if (inList) out += "</ul>";
      inList = false;
    };
    String(text || "").replace(/\r\n?/g, "\n").split("\n").forEach((raw) => {
      const line = raw.trim();
      if (!line) return close();
      const item = line.match(/^[>\-•*–—]\s*(.+)$/);
      if (item) {
        if (!inList) out += "<ul>";
        inList = true;
        out += `<li>${linkify(escapeHtml(item[1]))}</li>`;
      } else {
        close();
        out += `<p>${linkify(escapeHtml(line))}</p>`;
      }
    });
    close();
    return out;
  }

  // Conteúdo de texto ou regulamento pronto para a página: HTML do editor (limpo) ou texto comum (convertido).
  function richText(content) {
    const s = String(content || "");
    return /<\/?(p|h[1-6]|ul|ol|li|br|strong|em|b|i|a|blockquote|div|figure)\b/i.test(s) ? cleanHtml(s) : textToHtml(s);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDate(iso) {
    if (!iso) return "Fluxo contínuo";
    const [y, m, d] = iso.split("-");
    const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    return `${d} ${months[Number(m) - 1]} ${y}`;
  }

  function statusLabel(s) {
    return { aberto: "Inscrições abertas", continuo: "Chamada contínua", encerrado: "Encerrado" }[s] || s;
  }

  // origem: de onde a ficha foi aberta ("destaques", "biblioteca", "link_direto"), para a medição.
  function openBookModal(id, origem = "") {
    const book = CGC.book(id);
    if (!book) return;
    const s = CGC.settings();
    const preview = CGC.drivePreview(book.driveUrl);
    const modal = document.createElement("div");
    modal.className = "modal-root";
    modal.dataset.id = book.id;
    modal.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="book-title">
        <button class="modal-close" aria-label="Fechar">×</button>
        <div class="modal-grid">
          <div class="${coverClass(book, " lg")}" style="${coverStyle(book)}">
            ${coverImg(book, 800)}
            <span class="book-cover-kicker">Cria Gueto Cria</span>
            <h3 id="book-title">${escapeHtml(book.title)}</h3>
            <p>${escapeHtml(book.author)}</p>
            <span class="book-cover-meta">${book.year} · ${escapeHtml(canonicalGenre(book.genre))}</span>
          </div>
          <div class="modal-body">
            <p class="eyebrow">${escapeHtml(canonicalGenre(book.genre))}</p>
            <h2>${escapeHtml(book.title)}</h2>
            <p class="by">por <strong>${escapeHtml(book.author)}</strong></p>
            <p class="synopsis">${escapeHtml(book.synopsis)}</p>
            <ul class="facts">
              <li><span>Ano</span> ${book.year}</li>
              <li><span>Páginas</span> ${book.pages}</li>
            </ul>
            <div class="modal-actions">
              <a class="btn btn-solid" href="${preview || book.driveUrl}" target="_blank" rel="noopener" data-acao="ler">Ler na biblioteca</a>
              <a class="btn btn-ghost" href="${escapeHtml(mailLink(s.email, "Quero saber sobre o livro: " + book.title))}">Pedir por e-mail</a>
            </div>
            <p class="fine">O original digital está no acervo da editora (Google Drive). O link abre a pasta ou o arquivo compartilhado.</p>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add("is-on"));
    document.dispatchEvent(new CustomEvent("cgc:livro", { detail: { book, origem } })); // js/analytics.js
    const esc = (e) => {
      if (e.key === "Escape") close();
    };
    const close = () => {
      document.removeEventListener("keydown", esc);
      modal.classList.remove("is-on");
      setTimeout(() => modal.remove(), 280);
    };
    $(".modal-close", modal).addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    document.addEventListener("keydown", esc);
  }

  window.CGCUI = {
    $,
    $$,
    mountChrome,
    bookCard,
    escapeHtml,
    formatDate,
    statusLabel,
    openBookModal,
    mailLink,
    coverStyle,
    coverImg,
    coverClass,
    marquee,
    contestCard,
    GENRES,
    genreKey,
    canonicalGenre,
    genreChips,
    fold,
    postCard,
    postExcerpt,
    postUrl,
    postSource,
    cleanHtml,
    textToHtml,
    richText,
    contactCards,
    headerHTML,
    footerHTML,
  };
})();
