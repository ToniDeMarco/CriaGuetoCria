(function (global) {
  // Dados antigos, de quando a redação salvava só no navegador (usados na migração).
  const LEGACY_KEY = "cgc.store.v1";

  const cfg = global.CGC_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
  // As páginas públicas só leem, direto pela API REST (sem biblioteca externa).
  // O cliente completo (login e gravação) só existe na área da editora, que carrega js/vendor/supabase.js.
  const db = configured && global.supabase ? global.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  // Colunas de cada tabela, em camelCase; no banco ficam em snake_case (driveUrl -> drive_url).
  const COLS = {
    books: ["id", "title", "author", "year", "genre", "territory", "pages", "isbn", "driveUrl", "coverUrl", "synopsis"],
    contests: ["id", "title", "status", "category", "deadline", "publishedAt", "excerpt", "coverHue", "regulation"],
    posts: [
      "id", "title", "kind", "author", "publishedAt", "excerpt", "coverUrl", "coverCaption",
      "body", "source", "sourceUrl", "published",
    ],
  };
  // Pasta pública do Storage com as imagens dos textos (supabase/schema.sql).
  const IMAGE_BUCKET = "textos";

  let data = null;
  let loading = null;

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function uid(prefix) {
    return prefix + "-" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  // Endereço legível do texto: "Literatura é território" -> "literatura-e-territorio".
  function slugify(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70)
      .replace(/-+$/, "");
  }

  // Mais recentes primeiro (data de publicação; empate, o que foi criado depois).
  function sortPosts(list) {
    return list.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
  }

  function snake(key) {
    return key.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
  }

  function toRow(table, item) {
    const row = {};
    COLS[table].forEach((k) => {
      if (item[k] !== undefined) row[snake(k)] = item[k] === "" ? null : item[k];
    });
    return row;
  }

  function fromRow(table, row) {
    const item = {};
    COLS[table].forEach((k) => (item[k] = row[snake(k)]));
    return item;
  }

  // ID do arquivo num link do Drive (".../file/d/ID/view" ou "...?id=ID").
  function driveId(url) {
    const m = String(url || "").match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || String(url || "").match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return m ? m[1] : null;
  }

  function requireDb() {
    if (!configured) throw new Error("Supabase não configurado. Preencha js/config.js.");
    if (!db) throw new Error("Cliente do Supabase não carregado (js/vendor/supabase.js).");
  }

  function check(result) {
    if (result.error) throw new Error(result.error.message);
    return result.data;
  }

  // GET na API REST do Supabase (leitura pública, liberada pelas regras do banco).
  async function rest(path) {
    const res = await global.fetch(cfg.supabaseUrl + "/rest/v1/" + path, {
      headers: { apikey: cfg.supabaseAnonKey, Accept: "application/json" },
    });
    if (!res.ok) throw new Error("Supabase respondeu " + res.status + " em " + path.split("?")[0]);
    return res.json();
  }

  async function fetchAll() {
    if (!configured) {
      data = clone(global.CGC_SEED);
      data.posts = data.posts || [];
      api.source = "seed";
      return;
    }
    try {
      const [s, b, c] = await Promise.all([
        rest("settings?select=data&id=eq.1"),
        rest("books?select=*&order=created_at.desc,id.asc"),
        rest("contests?select=*&order=created_at.desc,id.asc"),
      ]);
      data = {
        settings: { ...global.CGC_SEED.settings, ...(s[0] && s[0].data) },
        books: b.map((r) => fromRow("books", r)),
        contests: c.map((r) => fromRow("contests", r)),
        posts: [],
      };
      api.source = "supabase";
      // Textos à parte: se a tabela ainda não existir no banco, o resto do site carrega normalmente.
      try {
        const p = await rest("posts?select=*&published=eq.true&order=published_at.desc.nullslast,created_at.desc");
        data.posts = p.map((r) => fromRow("posts", r));
      } catch (e) {
        console.error("Falha ao carregar os textos:", e);
        api.postsError = e.message;
      }
    } catch (e) {
      console.error("Falha ao carregar do Supabase:", e);
      data = clone(global.CGC_SEED);
      data.posts = data.posts || [];
      api.source = "erro";
      api.error = e.message;
    }
  }

  function revealSnapshots() {
    global.document.querySelectorAll("[data-snapshot]").forEach((el) => el.removeAttribute("data-snapshot"));
  }

  // Grava a lista inteira de uma tabela: insere/atualiza e depois apaga o que sobrou.
  async function replaceTable(table, items) {
    if (items.length) check(await db.from(table).upsert(items.map((x) => toRow(table, x))));
    const ids = items.map((x) => '"' + x.id + '"').join(",");
    const del = db.from(table).delete();
    check(await (ids ? del.not("id", "in", "(" + ids + ")") : del.neq("id", "")));
  }

  const api = {
    // "supabase", "seed" (sem config) ou "erro" (falhou e mostrou o catálogo inicial).
    source: null,
    error: null,
    postsError: null, // a tabela de textos falhou (ex.: SQL novo ainda não rodado no Supabase)
    configured,
    ready() {
      if (!loading) {
        loading = fetchAll();
        // A página desenha os dados ao vivo no .then() dela; só depois disso a cópia do deploy
        // (data-snapshot, ver scripts/build.mjs) volta a aparecer, já substituída.
        if (global.document) loading.then(() => setTimeout(revealSnapshots, 0));
      }
      return loading;
    },
    get() {
      return data;
    },
    settings() {
      return data.settings;
    },
    async updateSettings(patch) {
      requireDb();
      const next = { ...data.settings, ...patch };
      check(await db.from("settings").upsert({ id: 1, data: next }));
      data.settings = next;
      return next;
    },
    books() {
      return data.books;
    },
    book(id) {
      return data.books.find((b) => b.id === id) || null;
    },
    async upsertBook(book) {
      requireDb();
      if (!book.id) book.id = uid("b");
      check(await db.from("books").upsert(toRow("books", book)));
      const i = data.books.findIndex((b) => b.id === book.id);
      if (i >= 0) data.books[i] = { ...data.books[i], ...book };
      else data.books.unshift(book);
      return book;
    },
    async deleteBook(id) {
      requireDb();
      check(await db.from("books").delete().eq("id", id));
      data.books = data.books.filter((b) => b.id !== id);
    },
    contests() {
      return data.contests;
    },
    contest(id) {
      return data.contests.find((c) => c.id === id) || null;
    },
    // Status exibido: edital "aberto" com prazo vencido aparece como encerrado,
    // sem alterar o status salvo (se a redação prorrogar o prazo, ele reabre).
    statusOf(c) {
      if (c.status !== "aberto" || !c.deadline) return c.status;
      const d = new Date();
      const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      return c.deadline < today ? "encerrado" : c.status;
    },
    async upsertContest(item) {
      requireDb();
      if (!item.id) item.id = uid("c");
      if (!item.publishedAt) item.publishedAt = new Date().toISOString().slice(0, 10);
      check(await db.from("contests").upsert(toRow("contests", item)));
      const i = data.contests.findIndex((c) => c.id === item.id);
      if (i >= 0) data.contests[i] = { ...data.contests[i], ...item };
      else data.contests.unshift(item);
      return item;
    },
    async deleteContest(id) {
      requireDb();
      check(await db.from("contests").delete().eq("id", id));
      data.contests = data.contests.filter((c) => c.id !== id);
    },
    // Textos publicados (no site) ou todos, rascunhos inclusive (na área da editora, depois de refreshPosts).
    posts() {
      return data.posts;
    },
    post(id) {
      return data.posts.find((p) => p.id === id) || null;
    },
    // Recarrega os textos com a sessão da redação, para incluir os rascunhos.
    async refreshPosts() {
      requireDb();
      const rows = check(await db.from("posts").select("*").order("published_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }));
      data.posts = rows.map((r) => fromRow("posts", r));
      api.postsError = null;
      return data.posts;
    },
    async upsertPost(item) {
      requireDb();
      if (!item.publishedAt) item.publishedAt = new Date().toISOString().slice(0, 10);
      if (item.id) {
        check(await db.from("posts").upsert(toRow("posts", item)));
        const i = data.posts.findIndex((p) => p.id === item.id);
        if (i >= 0) data.posts[i] = { ...data.posts[i], ...item };
        else data.posts.unshift(item);
      } else {
        // Texto novo: o endereço vem do título e nunca sobrescreve outro (insert falha se já existir).
        const base = slugify(item.title) || "texto";
        let id = base;
        for (let n = 2; data.posts.some((p) => p.id === id); n++) id = base + "-" + n;
        check(await db.from("posts").insert(toRow("posts", { ...item, id })));
        item.id = id;
        data.posts.unshift(item);
      }
      sortPosts(data.posts);
      return item;
    },
    async deletePost(id) {
      requireDb();
      check(await db.from("posts").delete().eq("id", id));
      data.posts = data.posts.filter((p) => p.id !== id);
    },
    // Envia uma imagem (já reduzida pela área da editora) e devolve o endereço público dela.
    async uploadImage(blob, ext = "webp") {
      requireDb();
      const d = new Date();
      const path = d.getFullYear() + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" +
        Math.random().toString(36).slice(2, 10) + Date.now().toString(36) + "." + ext;
      check(await db.storage.from(IMAGE_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false }));
      return db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    },
    // Substitui todo o acervo (importar JSON ou migrar os dados antigos do navegador).
    async replaceAll(next) {
      requireDb();
      if (!next || !next.books || !next.contests || !next.settings) throw new Error("Arquivo inválido.");
      await replaceTable("books", next.books);
      await replaceTable("contests", next.contests);
      // Textos só entram quando o arquivo os traz (backups antigos não mexem neles).
      if (Array.isArray(next.posts)) await replaceTable("posts", next.posts);
      check(await db.from("settings").upsert({ id: 1, data: next.settings }));
      const posts = Array.isArray(next.posts) ? clone(next.posts) : data.posts;
      data = { settings: next.settings, books: clone(next.books), contests: clone(next.contests), posts };
    },
    exportJSON() {
      return JSON.stringify(data, null, 2);
    },
    importJSON(text) {
      return api.replaceAll(JSON.parse(text));
    },
    legacyData() {
      try {
        const parsed = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null");
        return parsed && parsed.books && parsed.contests && parsed.settings ? parsed : null;
      } catch (e) {
        return null;
      }
    },
    clearLegacy() {
      localStorage.removeItem(LEGACY_KEY);
    },
    async login(email, password) {
      requireDb();
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return false;
      if (await api.isAdmin()) return true;
      await db.auth.signOut();
      return false;
    },
    async logout() {
      if (db) await db.auth.signOut();
    },
    // Só conta como redação quem estiver logada e cadastrada na tabela "editors".
    async isAdmin() {
      if (!db) return false;
      const { data: s } = await db.auth.getSession();
      if (!s.session) return false;
      const { data: ok } = await db.rpc("is_editor");
      return ok === true;
    },
    async currentEmail() {
      if (!db) return "";
      const { data: s } = await db.auth.getSession();
      return (s.session && s.session.user.email) || "";
    },
    async changePassword(password) {
      requireDb();
      const { error } = await db.auth.updateUser({ password });
      if (error) throw new Error(error.message);
    },
    driveId,
    drivePreview(url) {
      if (!url) return "";
      const id = driveId(url);
      return id ? "https://drive.google.com/file/d/" + id + "/preview" : url;
    },
    // Endereço de imagem para a capa. Links do Drive viram miniatura em WebP na largura pedida,
    // direto do servidor de imagens do Google (sem o redirecionamento do Drive, que grava cookie).
    // O arquivo precisa estar compartilhado como "Qualquer pessoa com o link"; outros links passam direto.
    coverImage(url, width = 1000) {
      if (!url) return "";
      const id = driveId(url);
      return id ? "https://lh3.googleusercontent.com/d/" + id + "=w" + width + "-rw" : url;
    },
  };

  global.CGC = api;
})(window);
