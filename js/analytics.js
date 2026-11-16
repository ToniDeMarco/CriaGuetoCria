// Medição: Google Tag Manager (ou GA4 direto), Google Ads e Pixel da Meta.
// Com GTM, cada evento abaixo entra na camada de dados como { event: "<nome>", ...parâmetros }.
// Configure os IDs em js/config.js. Sem IDs, este arquivo não faz nada.
// LGPD: nenhum script de terceiros é carregado antes do "Aceitar" no aviso de cookies.
//
// Eventos enviados ao GA4 (parâmetros entre chaves):
//   view_item       Abrir a ficha de um livro {livro, autora, linha, genero, origem} + items
//                   origem: destaques (inicial), biblioteca ou link_direto (biblioteca.html?livro=ID)
//                   · Meta ViewContent
//   ler_livro       "Ler na biblioteca" (abre o Drive) {livro, autora, linha, genero} + items
//                   · Meta ViewContent · Ads conversão "leitura"
//   clique_contato  Qualquer canal de contato {canal, local, livro?}
//                   canal: email, whatsapp, instagram, facebook, youtube
//                   local: cabecalho, rodape, botao_flutuante, pagina_contato, ficha_livro, regulamento, pagina
//                   · e-mail também: Meta Contact · Ads conversão "contato"
//   view_regulation Abrir regulamento de concurso {concurso} · Meta ViewContent
// Para ver os parâmetros nos relatórios, cadastre-os no GA4 como dimensões personalizadas (README).
(function () {
  const cfg = (window.CGC_CONFIG && window.CGC_CONFIG.analytics) || {};
  const ids = { gtm: cfg.gtm || "", ga4: cfg.ga4 || "", ads: cfg.googleAds || "", meta: cfg.metaPixel || "" };
  if (!ids.gtm && !ids.ga4 && !ids.ads && !ids.meta) return;

  const KEY = "cgc.consent";
  let loaded = false;

  function read() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }
  function save(v) {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {}
  }

  function script(src) {
    const s = document.createElement("script");
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }

  function load() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    if (ids.gtm) {
      // Mesmo início do código oficial do GTM, só que depois do consentimento.
      dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      script("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(ids.gtm));
    }
    const gtagId = ids.ga4 || ids.ads;
    if (gtagId) {
      window.gtag = function () {
        dataLayer.push(arguments);
      };
      gtag("js", new Date());
      if (ids.ga4) gtag("config", ids.ga4);
      if (ids.ads) gtag("config", ids.ads);
      script("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(gtagId));
    }
    if (ids.meta) {
      /* eslint-disable */
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[]}(window);
      /* eslint-enable */
      fbq("init", ids.meta);
      fbq("track", "PageView");
      script("https://connect.facebook.net/en_US/fbevents.js");
    }
  }

  // Evento único que vira GA4 + Meta + conversão do Ads, conforme o que estiver configurado.
  // metaParams: parâmetros próprios para o Pixel da Meta (sem eles, vão os mesmos do GA4).
  function track(ga4Name, metaName, params, adsKey, metaParams) {
    if (!loaded) return;
    if (ids.gtm) {
      // No GTM o evento vai para a camada de dados; os livros vão em ecommerce.items (formato do GA4).
      const { items, ...rest } = params || {};
      if (items) dataLayer.push({ ecommerce: null }); // limpa o item anterior
      dataLayer.push({ event: ga4Name, ...rest, ...(items ? { ecommerce: { items } } : {}) });
    }
    if (window.gtag) {
      if (ids.ga4) gtag("event", ga4Name, params || {});
      const label = adsKey && cfg.adsConversions && cfg.adsConversions[adsKey];
      if (label) gtag("event", "conversion", { send_to: label });
    }
    if (window.fbq && metaName) fbq("track", metaName, metaParams || params || {});
  }

  function bookParams(book) {
    return {
      livro: book.title,
      autora: book.author,
      linha: book.territory,
      genero: book.genre,
      items: [{ item_id: book.id, item_name: book.title, item_brand: book.author, item_category: book.territory, item_category2: book.genre }],
    };
  }
  const bookMeta = (book) => ({ content_type: "product", content_ids: [book.id], content_name: book.title });

  // Ficha aberta (clique no livro ou link direto): o aviso vem de CGCUI.openBookModal.
  document.addEventListener("cgc:livro", (e) => {
    const { book, origem } = e.detail;
    track("view_item", "ViewContent", { ...bookParams(book), origem: origem || "outro" }, null, bookMeta(book));
  });

  function channelOf(href) {
    if (/^mailto:/i.test(href)) return "email";
    if (/whatsapp\.com|wa\.me/i.test(href)) return "whatsapp";
    if (/instagram\.com/i.test(href)) return "instagram";
    if (/facebook\.com/i.test(href)) return "facebook";
    if (/youtube\.com|youtu\.be/i.test(href)) return "youtube";
    return "";
  }
  function placeOf(a) {
    if (a.closest(".wa-float")) return "botao_flutuante";
    if (a.closest(".site-header, .topbar")) return "cabecalho";
    if (a.closest(".site-footer")) return "rodape";
    if (a.closest(".contact-card")) return "pagina_contato";
    if (a.closest(".modal-root")) return "ficha_livro";
    if (/concurso\.html$/.test(location.pathname)) return "regulamento";
    return "pagina";
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    const href = a.getAttribute("href") || "";
    const modal = a.closest(".modal-root");
    const book = modal && window.CGC && CGC.book(modal.dataset.id);
    const canal = channelOf(href);
    if (canal) {
      const params = { canal, local: placeOf(a), link_url: a.href };
      if (book) params.livro = book.title;
      if (canal === "email") track("clique_contato", "Contact", params, "contato", { content_name: params.local });
      else track("clique_contato", null, params);
    } else if (a.dataset.acao === "ler" && book) {
      track("ler_livro", "ViewContent", bookParams(book), "leitura", bookMeta(book));
    } else if (/concurso\.html\?id=/.test(href)) {
      const id = new URL(a.href).searchParams.get("id");
      const contest = window.CGC && CGC.contest(id);
      track("view_regulation", "ViewContent", { concurso: contest ? contest.title : id });
    }
  });

  function banner() {
    const box = document.createElement("div");
    box.className = "consent";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Aviso de cookies");
    box.innerHTML = `
      <p>Usamos cookies para medir visitas e anúncios e melhorar o que a casa publica. Você escolhe.</p>
      <div class="consent-actions">
        <button class="btn btn-ghost dark" data-c="no">Recusar</button>
        <button class="btn btn-solid" data-c="yes">Aceitar</button>
      </div>`;
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]");
      if (!b) return;
      save(b.dataset.c === "yes" ? "granted" : "denied");
      if (b.dataset.c === "yes") load();
      box.remove();
    });
    document.body.appendChild(box);
  }

  const choice = read();
  if (choice === "granted") load();
  else if (choice !== "denied") {
    // o aviso entra depois que a página já apareceu, sem atrapalhar o carregamento
    if (document.readyState === "complete") banner();
    else window.addEventListener("load", banner);
  }

  window.CGCAnalytics = { track };
})();
