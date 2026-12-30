(function () {
  const view = document.getElementById("view");
  const login = document.getElementById("login-screen");
  const shell = document.getElementById("admin-shell");
  const err = document.getElementById("err");
  const loginBtn = document.getElementById("do-login");

  // Formulário de texto com alterações ainda não salvas: avisa antes de sair dele.
  let dirty = false;
  window.addEventListener("beforeunload", (e) => {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });
  function leaveForm() {
    if (dirty && !confirm("O texto tem alterações que não foram salvas. Sair mesmo assim?")) return false;
    dirty = false;
    return true;
  }

  function show(id) {
    if (!leaveForm()) return;
    document.querySelectorAll(".linkish").forEach((b) => b.classList.toggle("is-on", b.dataset.view === id));
    const map = { dash: dash, books: books, contests: contests, posts: postsView, settings: settings };
    (map[id] || dash)();
  }

  // Executa uma gravação no Supabase travando o botão e avisando se der erro.
  async function run(btn, fn) {
    if (btn) btn.disabled = true;
    try {
      await fn();
      return true;
    } catch (e) {
      alert("Não foi possível salvar: " + e.message);
      return false;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function dash() {
    const data = CGC.get();
    view.innerHTML = `
      <h1>Redação</h1>
      ${CGC.source === "erro" ? `<p class="warn">Falha ao carregar o banco (${CGCUI.escapeHtml(CGC.error)}). Os números abaixo são do catálogo inicial, não do site publicado.</p>` : ""}
      <div class="stats">
        <div class="stat"><b>${data.books.length}</b>livros no acervo</div>
        <div class="stat"><b>${data.contests.length}</b>editais publicados</div>
        <div class="stat"><b>${data.contests.filter((c) => CGC.statusOf(c) !== "encerrado").length}</b>chamadas ativas</div>
        <div class="stat"><b>${data.posts.filter((p) => p.published).length}</b>textos publicados</div>
      </div>
      <p>Esta área alimenta o site público. Os livros apontam para o Google Drive da editora. Os concursos publicam o regulamento integral.</p>
      <p class="warn">O que você salva aqui vai direto para o site. Editais com prazo vencido aparecem como encerrados automaticamente. Troque o WhatsApp, Instagram, Facebook e YouTube em Configurações.</p>
    `;
  }

  function books() {
    const rows = CGC.books()
      .map(
        (b) => `<tr>
        <td>${CGCUI.escapeHtml(b.title)}</td>
        <td>${CGCUI.escapeHtml(b.author)}</td>
        <td>${CGCUI.escapeHtml(b.genre)}</td>
        <td>${b.year}</td>
        <td>${b.coverUrl ? "Sim" : "—"}</td>
        <td class="row-actions">
          <button class="btn btn-ghost light" data-edit="${b.id}">Editar</button>
          <button class="btn btn-ghost light" data-del="${b.id}">Apagar</button>
        </td>
      </tr>`
      )
      .join("");
    view.innerHTML = `
      <h1>Biblioteca</h1>
      <p><button class="btn btn-solid" id="new-book">Novo livro</button></p>
      <div style="overflow:auto"><table class="table"><thead><tr>
        <th>Título</th><th>Autora</th><th>Gênero</th><th>Ano</th><th>Capa</th><th></th>
      </tr></thead><tbody>${rows}</tbody></table></div>
      <div id="form"></div>
    `;
    view.querySelector("#new-book").onclick = () => bookForm(null);
    view.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => bookForm(CGC.book(b.dataset.edit))));
    view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (confirm("Apagar este título do acervo?") && (await run(b, () => CGC.deleteBook(b.dataset.del)))) books();
    }));
  }

  // Gênero: primeiro os gêneros da editora (os filtros da biblioteca, CGCUI.GENRES), depois outros
  // já usados no acervo, + "Outro" para digitar um novo. Variações ("Contos", "Infantojuvenil")
  // contam como o gênero da editora equivalente (CGCUI.genreKey).
  const NEW = "__novo";

  function genreOptionsFor(current) {
    const seen = new Set(CGCUI.GENRES.map(CGCUI.genreKey));
    const extra = [];
    [...CGC.books().map((b) => b.genre), current].forEach((v) => {
      v = String(v || "").trim();
      if (v && !seen.has(CGCUI.genreKey(v))) {
        seen.add(CGCUI.genreKey(v));
        extra.push(v);
      }
    });
    return [...CGCUI.GENRES, ...extra.sort((a, b) => a.localeCompare(b, "pt-BR"))];
  }

  function choiceField(id, label, current, options) {
    return `<div class="field"><span>${label}</span>
        <select id="${id}">${options.map((x) => `<option ${x === current ? "selected" : ""}>${CGCUI.escapeHtml(x)}</option>`).join("")}
          <option value="${NEW}">+ Outro (digitar novo)</option></select>
        <input id="${id}-novo" placeholder="Digite o novo valor" hidden />
      </div>`;
  }

  // Liga o "Outro" ao campo de texto. Devolve uma função que lê o valor escolhido:
  // um novo valor equivalente a um existente (maiúsculas, acentos, plural) usa a grafia existente.
  function wireChoice(id, options) {
    const sel = document.getElementById(id);
    const input = document.getElementById(id + "-novo");
    sel.addEventListener("change", () => {
      input.hidden = sel.value !== NEW;
      if (!input.hidden) input.focus();
    });
    return () => {
      if (sel.value !== NEW) return sel.value;
      const typed = input.value.trim().replace(/\s+/g, " ");
      if (!typed) return "";
      const same = options.find((o) => CGCUI.genreKey(o) === CGCUI.genreKey(typed));
      return same || typed.charAt(0).toLocaleUpperCase("pt-BR") + typed.slice(1);
    };
  }

  // De onde vem a capa do livro. Não há coluna própria: deduz pelo que está gravado em coverUrl.
  const COVER_PAGE = "pagina";
  const COVER_LINK = "link";
  const COVER_DRAWN = "desenhada";
  function coverModeOf(b, isNew) {
    if (isNew) return COVER_PAGE;
    if (!b.coverUrl) return COVER_DRAWN;
    const id = CGC.driveId(b.coverUrl);
    return id && id === CGC.driveId(b.driveUrl) ? COVER_PAGE : COVER_LINK;
  }

  function bookForm(book) {
    const b = book || {
      title: "", author: "", year: new Date().getFullYear(), genre: "Poesia",
      pages: 120, driveUrl: "", synopsis: "",
    };
    // "Contos" de um livro antigo já aparece como "Conto" (e é gravado assim ao salvar).
    const genre = CGCUI.canonicalGenre(b.genre);
    const genreOptions = genreOptionsFor(genre);
    const mode = coverModeOf(b, !book);
    const form = document.getElementById("form");
    form.innerHTML = `
      <h2 style="font-family:var(--display)">${book ? "Editar título" : "Novo título"}</h2>
      <div class="field"><span>Título</span><input id="t" value="${CGCUI.escapeHtml(b.title)}" /></div>
      <div class="field"><span>Autora</span><input id="a" value="${CGCUI.escapeHtml(b.author)}" /></div>
      <div class="field"><span>Ano</span><input id="y" type="number" value="${b.year}" /></div>
      ${choiceField("g", "Gênero (os cinco primeiros são os filtros da biblioteca)", genre, genreOptions)}
      <div class="field"><span>Páginas</span><input id="p" type="number" value="${b.pages}" /></div>
      <div class="field"><span>Link do livro no Google Drive (compartilhado como "Qualquer pessoa com o link")</span><input id="d" value="${CGCUI.escapeHtml(b.driveUrl || "")}" placeholder="https://drive.google.com/file/d/.../view" /></div>
      <div class="field"><span>Capa</span>
        <select id="cm">
          <option value="${COVER_PAGE}" ${mode === COVER_PAGE ? "selected" : ""}>Primeira página do livro (do link acima)</option>
          <option value="${COVER_LINK}" ${mode === COVER_LINK ? "selected" : ""}>Outra imagem do Google Drive</option>
          <option value="${COVER_DRAWN}" ${mode === COVER_DRAWN ? "selected" : ""}>Capa desenhada pelo site</option>
        </select>
      </div>
      <div class="field" id="cv-field"><span>Link da imagem da capa no Google Drive (compartilhada como "Qualquer pessoa com o link")</span><input id="cv" value="${mode === COVER_LINK ? CGCUI.escapeHtml(b.coverUrl || "") : ""}" placeholder="https://drive.google.com/file/d/.../view" /></div>
      <div id="cover-preview" style="width:160px;margin:0 0 6px"></div>
      <p id="cover-hint" style="margin:0 0 18px;max-width:420px;font-size:12px;opacity:0.75"></p>
      <div class="field"><span>Sinopse</span><textarea id="s">${CGCUI.escapeHtml(b.synopsis)}</textarea></div>
      <button class="btn btn-solid" id="save">Publicar no acervo</button>
    `;
    const drive = document.getElementById("d");
    const coverMode = document.getElementById("cm");
    const cover = document.getElementById("cv");
    const coverField = document.getElementById("cv-field");
    const hint = document.getElementById("cover-hint");
    const preview = document.getElementById("cover-preview");
    // O que vai para o banco: "primeira página" grava o próprio link do livro como capa
    // (o site transforma links do Drive em imagem: de um PDF, sai a primeira página).
    const coverValue = () => {
      if (coverMode.value === COVER_LINK) return cover.value.trim();
      if (coverMode.value === COVER_PAGE && CGC.driveId(drive.value)) return drive.value.trim();
      return ""; // capa desenhada (ou link do livro que não é de um arquivo do Drive)
    };
    const renderPreview = () => {
      coverField.hidden = coverMode.value !== COVER_LINK;
      hint.textContent =
        coverMode.value === COVER_PAGE
          ? drive.value.trim() && !CGC.driveId(drive.value)
            ? "Esse link não é de um arquivo do Drive: a capa desenhada será usada. Use o link do arquivo (…/file/d/…), não o de uma pasta."
            : "Se a primeira página do arquivo for em branco, a capa sai branca: nesse caso, escolha outra opção."
          : "";
      const draft = { ...b, title: document.getElementById("t").value || "Título", author: document.getElementById("a").value, coverUrl: coverValue() };
      preview.innerHTML = `<div class="${CGCUI.coverClass(draft)}" style="${CGCUI.coverStyle(draft)}">
        ${CGCUI.coverImg(draft)}
        <span class="book-cover-kicker">Cria Gueto Cria</span>
        <h3>${CGCUI.escapeHtml(draft.title)}</h3>
        <p>${CGCUI.escapeHtml(draft.author)}</p>
      </div>`;
    };
    [cover, drive].forEach((el) => el.addEventListener("input", renderPreview));
    coverMode.addEventListener("change", () => {
      renderPreview();
      if (coverMode.value === COVER_LINK) cover.focus();
    });
    renderPreview();
    const readGenre = wireChoice("g", genreOptions);
    const save = form.querySelector("#save");
    save.onclick = async () => {
      const genre = readGenre();
      if (!genre) return alert("Digite o novo gênero (ou escolha um da lista).");
      const ok = await run(save, () => CGC.upsertBook({
        ...b,
        title: document.getElementById("t").value.trim(),
        author: document.getElementById("a").value.trim(),
        year: Number(document.getElementById("y").value),
        genre,
        pages: Number(document.getElementById("p").value),
        driveUrl: drive.value.trim(),
        coverUrl: coverValue(),
        synopsis: document.getElementById("s").value.trim(),
      }));
      if (ok) books();
    };
    form.scrollIntoView({ behavior: "smooth" });
  }

  function contests() {
    const rows = CGC.contests()
      .map(
        (c) => `<tr>
        <td>${CGCUI.escapeHtml(c.title)}</td>
        <td>${CGCUI.statusLabel(CGC.statusOf(c))}</td>
        <td>${CGCUI.formatDate(c.deadline)}</td>
        <td class="row-actions">
          <button class="btn btn-ghost light" data-edit="${c.id}">Editar</button>
          <button class="btn btn-ghost light" data-del="${c.id}">Apagar</button>
        </td>
      </tr>`
      )
      .join("");
    view.innerHTML = `
      <h1>Concursos</h1>
      <p><button class="btn btn-solid" id="new-c">Novo regulamento</button></p>
      <div style="overflow:auto"><table class="table"><thead><tr>
        <th>Edital</th><th>Status</th><th>Prazo</th><th></th>
      </tr></thead><tbody>${rows}</tbody></table></div>
      <div id="form"></div>
    `;
    view.querySelector("#new-c").onclick = () => leaveForm() && contestForm(null);
    view.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => leaveForm() && contestForm(CGC.contest(b.dataset.edit))));
    view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (confirm("Apagar este edital?") && (await run(b, () => CGC.deleteContest(b.dataset.del)))) contests();
    }));
  }

  // Datas no formato brasileiro na área da editora; no banco ficam como AAAA-MM-DD.
  function toDateBr(iso) {
    const [y, m, d] = String(iso || "").split("-");
    return y && m && d ? `${d}/${m}/${y}` : "";
  }
  // Aceita 15/12/2026, 15-12-2026, 15.12.2026, 15/12/26, 15122026 (e o antigo 2026-12-15).
  // Devolve "AAAA-MM-DD", "" se vazio, ou null se não for uma data válida.
  function parseDateBr(text) {
    const t = String(text || "").trim();
    if (!t) return "";
    let g, d, m, y;
    if ((g = t.match(/^(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{4}|\d{2})$/))) [, d, m, y] = g;
    else if ((g = t.match(/^(\d{2})(\d{2})(\d{4})$/))) [, d, m, y] = g;
    else if ((g = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = g;
    else return null;
    d = Number(d);
    m = Number(m);
    y = Number(y);
    if (y < 100) y += 2000;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null; // 31/02, 15/13...
    return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }

  function contestForm(item) {
    const c = item || {
      title: "", status: "aberto", category: "Poesia", deadline: "", excerpt: "", regulation: "<h2>1. Do objeto</h2><p></p>",
    };
    const form = document.getElementById("form");
    form.innerHTML = `
      <h2 style="font-family:var(--display)">${item ? "Editar edital" : "Novo edital"}</h2>
      <div class="field"><span>Título</span><input id="t" value="${CGCUI.escapeHtml(c.title)}" /></div>
      <div class="field"><span>Categoria</span><input id="cat" value="${CGCUI.escapeHtml(c.category)}" /></div>
      <div class="field"><span>Status</span>
        <select id="st">
          <option value="aberto" ${c.status==="aberto"?"selected":""}>Inscrições abertas</option>
          <option value="continuo" ${c.status==="continuo"?"selected":""}>Chamada contínua</option>
          <option value="encerrado" ${c.status==="encerrado"?"selected":""}>Encerrado</option>
        </select>
      </div>
      <div class="field"><span>Prazo (dia/mês/ano, por exemplo 15/12/2026). Deixe vazio se a chamada for contínua.</span>
        <input id="dl" value="${toDateBr(c.deadline)}" placeholder="dd/mm/aaaa" maxlength="10" autocomplete="off" style="max-width:220px" /></div>
      <p class="field-hint" id="dl-info"></p>
      <div class="field"><span>Resumo na vitrine</span><textarea id="ex">${CGCUI.escapeHtml(c.excerpt)}</textarea></div>
      <div class="field"><span>Regulamento</span></div>
      ${editorMarkup({ quote: false, placeholder: "Escreva ou cole o regulamento aqui." })}
      <p class="field-hint">Use <strong>Subtítulo</strong> para cada parte (1. Do objeto, 2. Das inscrições...) e as listas para passos e
        documentos. Pode colar direto do Word ou do Google Docs; e-mails e links digitados viram links no site.</p>
      <p class="row-actions"><button class="btn btn-solid" id="save">Publicar regulamento</button><button class="btn btn-ghost light" id="cancel">Cancelar</button></p>
    `;
    const editor = setupEditor(form, c.regulation);
    form.addEventListener("input", () => (dirty = true));

    // Prazo: a barra entra sozinha depois do dia e do mês; embaixo, a data por extenso confirma a leitura.
    const dl = document.getElementById("dl");
    const info = document.getElementById("dl-info");
    const showDeadline = () => {
      const iso = parseDateBr(dl.value);
      if (iso === "") info.textContent = "Sem prazo: o edital fica como chamada contínua ou pelo status escolhido.";
      else if (iso === null) info.textContent = dl.value.trim().length >= 8 ? "Data não reconhecida. Use dia/mês/ano, por exemplo 15/12/2026." : "";
      else {
        const past = iso < new Date().toISOString().slice(0, 10);
        info.textContent = "Prazo: " + CGCUI.formatDate(iso) + (past ? ". Essa data já passou: o edital aparece como encerrado." : ".");
      }
    };
    dl.addEventListener("input", (e) => {
      if (e.inputType && e.inputType.startsWith("insert")) {
        let v = dl.value.replace(/\/{2,}/g, "/");
        if (/^\d{2}$/.test(v) || /^\d{1,2}\/\d{2}$/.test(v)) v += "/";
        dl.value = v;
      }
      showDeadline();
    });
    dl.addEventListener("blur", () => {
      const iso = parseDateBr(dl.value);
      if (iso) dl.value = toDateBr(iso); // 5-1-27 vira 05/01/2027
    });
    showDeadline();

    document.getElementById("cancel").onclick = () => {
      if (leaveForm()) contests();
    };
    const save = form.querySelector("#save");
    save.onclick = async () => {
      const deadline = parseDateBr(dl.value);
      if (deadline === null) {
        alert("Não entendi o prazo. Use dia/mês/ano, por exemplo 15/12/2026, ou deixe vazio.");
        dl.focus();
        return;
      }
      const ok = await run(save, () => CGC.upsertContest({
        ...c,
        title: document.getElementById("t").value.trim(),
        category: document.getElementById("cat").value.trim(),
        status: document.getElementById("st").value,
        deadline: deadline || null,
        excerpt: document.getElementById("ex").value.trim(),
        regulation: editor.html(),
      }));
      if (ok) {
        dirty = false;
        contests();
      }
    };
    form.scrollIntoView({ behavior: "smooth" });
  }

  // ------------------------------------------------------------ textos

  const KINDS = ["Opinião", "Notícia", "Acadêmico ou Teórico"];
  const esc = (v) => CGCUI.escapeHtml(v);
  const today = () => {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };

  // Reduz a foto no próprio navegador antes de enviar (lado maior até 1600 px, WebP):
  // uma foto de celular de 5 MB vira algo em torno de 200 KB e o site continua leve.
  async function shrinkImage(file, max = 1600) {
    if (!/^image\//.test(file.type)) throw new Error("o arquivo escolhido não é uma imagem.");
    if (file.type === "image/gif") {
      if (file.size > 5 * 1024 * 1024) throw new Error("GIF acima de 5 MB.");
      return { blob: file, ext: "gif" }; // GIF animado perderia a animação no canvas
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, fail) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => fail(new Error("o navegador não conseguiu abrir a imagem. Use JPG, PNG ou WebP."));
        i.src = url;
      });
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      let blob = await new Promise((ok) => canvas.toBlob(ok, "image/webp", 0.82));
      if (!blob || blob.type !== "image/webp") blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
      return { blob, ext: blob.type === "image/webp" ? "webp" : "jpg" };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function uploadImage(file, btn) {
    const label = btn && btn.textContent;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Enviando…";
    }
    try {
      const { blob, ext } = await shrinkImage(file);
      return await CGC.uploadImage(blob, ext);
    } catch (e) {
      alert("Não foi possível enviar a imagem: " + e.message);
      return null;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = label;
      }
    }
  }

  // ------------------------------------------------------------ editor visual (textos e regulamentos)

  function editorMarkup({ images = false, quote = true, placeholder = "" } = {}) {
    return `
      <div class="editor-bar" role="toolbar" aria-label="Formatação do texto">
        <button type="button" data-cmd="p" title="Parágrafo normal">Parágrafo</button>
        <button type="button" data-cmd="h2" title="Subtítulo (por exemplo: 1. Das inscrições)">Subtítulo</button>
        <span class="sep"></span>
        <button type="button" data-cmd="bold" title="Negrito (Ctrl+B)"><b>N</b></button>
        <button type="button" data-cmd="italic" title="Itálico (Ctrl+I)"><i>I</i></button>
        ${quote ? `<button type="button" data-cmd="blockquote" title="Citação em destaque">Citação</button>` : ""}
        <button type="button" data-cmd="ul" title="Lista com marcadores">• Lista</button>
        <button type="button" data-cmd="ol" title="Lista numerada">1. Lista</button>
        <button type="button" data-cmd="link" title="Transformar a seleção em link">Link</button>
        <span class="sep"></span>
        ${images ? `<button type="button" data-cmd="image" title="Inserir imagem onde está o cursor">Imagem</button>` : ""}
        <button type="button" data-cmd="undo" title="Desfazer (Ctrl+Z)">Desfazer</button>
        <button type="button" data-cmd="clear" title="Tirar negrito, itálico e link do trecho selecionado">Limpar formatação</button>
      </div>
      <div class="editor post-body" id="ed" contenteditable="true" spellcheck="true" lang="pt-BR"
        data-placeholder="${esc(placeholder)}"></div>
      ${images ? `<input type="file" id="img-file" accept="image/*" hidden />` : ""}`;
  }

  // Liga a barra ao editor. initial: HTML salvo ou texto comum (regulamentos antigos), que vira parágrafos e listas.
  // Devolve html(): o conteúdo limpo, pronto para salvar.
  function setupEditor(form, initial, { images = false } = {}) {
    const ed = form.querySelector("#ed");
    const bar = form.querySelector(".editor-bar");
    const fileInput = form.querySelector("#img-file");
    const imageBtn = bar.querySelector('[data-cmd="image"]');
    ed.innerHTML = CGCUI.richText(initial);
    try {
      document.execCommand("defaultParagraphSeparator", false, "p"); // Enter cria <p>, não <div>
    } catch (e) {}

    // Guarda onde está o cursor, porque clicar na barra ou abrir a janela de arquivo tira o foco do texto.
    let range = null;
    const saveRange = () => {
      const sel = getSelection();
      if (sel.rangeCount && ed.contains(sel.anchorNode)) range = sel.getRangeAt(0).cloneRange();
    };
    const restoreRange = () => {
      ed.focus();
      if (!range) return;
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    };
    ["keyup", "mouseup", "input"].forEach((ev) => ed.addEventListener(ev, saveRange));
    const insertImage = async (file) => {
      const url = await uploadImage(file, imageBtn);
      if (!url) return;
      const caption = (prompt("Legenda ou crédito da imagem (opcional):", "") || "").trim();
      restoreRange();
      document.execCommand("insertHTML", false,
        `<figure><img src="${esc(url)}" alt="${esc(caption)}" />${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure><p><br></p>`);
      saveRange();
      dirty = true;
    };

    bar.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) e.preventDefault(); // não tira a seleção do texto
    });
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-cmd]");
      if (!b) return;
      const cmd = b.dataset.cmd;
      if (cmd === "image") {
        saveRange();
        fileInput.click();
        return;
      }
      restoreRange();
      if (cmd === "p" || cmd === "h2" || cmd === "blockquote") document.execCommand("formatBlock", false, "<" + cmd + ">");
      else if (cmd === "bold" || cmd === "italic" || cmd === "undo") document.execCommand(cmd);
      else if (cmd === "ul") document.execCommand("insertUnorderedList");
      else if (cmd === "ol") document.execCommand("insertOrderedList");
      else if (cmd === "clear") {
        document.execCommand("removeFormat");
        document.execCommand("unlink");
      } else if (cmd === "link") {
        let url = (prompt("Endereço do link (site ou e-mail):", "https://") || "").trim();
        if (!url || url === "https://") return;
        if (!/^(https?:\/\/|mailto:)/i.test(url)) url = (url.includes("@") && !url.includes("/") ? "mailto:" : "https://") + url;
        restoreRange();
        if (getSelection().isCollapsed) document.execCommand("insertHTML", false, `<a href="${esc(url)}">${esc(url.replace(/^mailto:/, ""))}</a>`);
        else document.execCommand("createLink", false, url);
      }
      saveRange();
      dirty = true;
    });
    if (fileInput) {
      fileInput.onchange = async (e) => {
        const file = e.target.files[0];
        e.target.value = "";
        if (file) await insertImage(file);
      };
    }

    // Colar: só a formatação básica entra (ver CGCUI.cleanHtml). Texto sem formatação vira parágrafos e listas.
    ed.addEventListener("paste", (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      e.preventDefault();
      const file = [...cd.files].find((f) => f.type.startsWith("image/"));
      if (file && !cd.getData("text/html")) {
        if (images) {
          saveRange();
          insertImage(file);
        }
        return;
      }
      let html = CGCUI.cleanHtml(cd.getData("text/html")) || CGCUI.textToHtml(cd.getData("text/plain"));
      // Um trecho curto (um parágrafo só) entra no meio da frase, sem quebrar o parágrafo.
      if (/^<p>(?:(?!<\/?p>)[\s\S])*<\/p>$/.test(html)) html = html.slice(3, -4);
      if (html) document.execCommand("insertHTML", false, html);
      dirty = true;
    });
    // Arrastar uma foto para dentro do texto: envia e insere onde ela foi solta.
    ed.addEventListener("drop", (e) => {
      const file = [...(e.dataTransfer ? e.dataTransfer.files : [])].find((f) => f.type.startsWith("image/"));
      if (!file) return;
      e.preventDefault();
      if (!images) return;
      const at = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
      if (at) range = at;
      insertImage(file);
    });

    return { el: ed, html: () => CGCUI.cleanHtml(ed.innerHTML) };
  }

  function postsView() {
    const list = CGC.posts();
    const rows = list
      .map(
        (p) => `<tr>
        <td>${esc(p.title)}</td>
        <td>${esc(p.kind)}</td>
        <td>${p.publishedAt ? CGCUI.formatDate(p.publishedAt) : "—"}</td>
        <td><span class="status-pill ${p.published ? "is-pub" : "is-draft"}">${p.published ? "No site" : "Rascunho"}</span></td>
        <td class="row-actions">
          <button class="btn btn-ghost light" data-edit="${esc(p.id)}">Editar</button>
          ${p.published ? `<a class="btn btn-ghost light" href="${CGCUI.postUrl(p)}" target="_blank" rel="noopener">Ver</a>` : ""}
          <button class="btn btn-ghost light" data-del="${esc(p.id)}">Apagar</button>
        </td>
      </tr>`
      )
      .join("");
    view.innerHTML = `
      <h1>Textos</h1>
      ${CGC.postsError ? `<p class="warn">Não foi possível ler os textos do banco (${esc(CGC.postsError)}). Se é a primeira vez, rode o arquivo supabase/schema.sql no Supabase (SQL Editor &gt; New query &gt; Run).</p>` : ""}
      <p>Opinião, notícias e textos acadêmicos ou teóricos. Aparecem na aba <a href="textos.html" target="_blank" rel="noopener" style="text-decoration:underline">Textos</a> do site, do mais recente para o mais antigo. Rascunhos ficam só aqui.</p>
      <p><button class="btn btn-solid" id="new-post">Novo texto</button></p>
      ${list.length ? `<div style="overflow:auto"><table class="table"><thead><tr>
        <th>Título</th><th>Tipo</th><th>Data</th><th>Situação</th><th></th>
      </tr></thead><tbody>${rows}</tbody></table></div>` : "<p>Nenhum texto ainda.</p>"}
      <div id="form"></div>
    `;
    view.querySelector("#new-post").onclick = () => leaveForm() && postForm(null);
    view.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => leaveForm() && postForm(CGC.post(b.dataset.edit))));
    view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Apagar este texto do site? Não dá para desfazer.")) return;
      if (await run(b, () => CGC.deletePost(b.dataset.del))) {
        dirty = false;
        postsView();
      }
    }));
  }

  function postForm(item) {
    const p = item || {
      title: "", kind: "Opinião", author: "", publishedAt: today(), excerpt: "", coverUrl: "", coverCaption: "",
      body: "", source: "", sourceUrl: "", published: true,
    };
    // Texto antigo com outro tipo (ex.: "Ensaio"): o tipo aparece marcado como antigo, para não mudar sem querer.
    const kinds = KINDS.includes(p.kind) || !p.kind ? KINDS : [...KINDS, p.kind];
    const form = document.getElementById("form");
    form.innerHTML = `
      <h2 style="font-family:var(--display)">${item ? "Editar texto" : "Novo texto"}</h2>
      <div class="field"><span>Título</span><input id="t" value="${esc(p.title)}" /></div>
      <div class="field"><span>Tipo</span>
        <select id="k">${kinds.map((x) => `<option value="${esc(x)}" ${x === p.kind ? "selected" : ""}>${esc(x)}${KINDS.includes(x) ? "" : " (tipo antigo: escolha um dos acima)"}</option>`).join("")}</select>
      </div>
      <div class="field"><span>Autoria</span><input id="a" value="${esc(p.author || "")}" placeholder="Nome de quem assina o texto" /></div>
      <div class="field"><span>Data de publicação</span><input id="dt" type="date" value="${esc(p.publishedAt || today())}" /></div>
      <div class="field"><span>Resumo (duas ou três linhas). Aparece na lista de textos, no Google e quando alguém compartilha o link.</span>
        <textarea id="ex" style="min-height:80px">${esc(p.excerpt || "")}</textarea></div>
      <div class="field"><span>Imagem de capa (opcional)</span>
        <div class="upload-row">
          <input id="cv" value="${esc(p.coverUrl || "")}" placeholder="Envie do computador ou cole um link (Google Drive ou endereço da imagem)" />
          <button type="button" class="btn btn-ghost light" id="cv-btn">Enviar imagem</button>
          <input type="file" id="cv-file" accept="image/*" hidden />
        </div>
      </div>
      <div class="cover-preview" id="cv-prev"></div>
      <div class="field"><span>Legenda ou crédito da capa (opcional)</span><input id="cc" value="${esc(p.coverCaption || "")}" /></div>
      <div class="field"><span>Texto</span></div>
      ${editorMarkup({ images: true, placeholder: "Escreva aqui ou cole o texto do Word ou do Google Docs." })}
      <p class="field-hint">Pode colar direto do Word ou do Google Docs: parágrafos, negrito, itálico e subtítulos vêm junto; fontes, cores e
        tamanhos ficam de fora para o texto seguir o visual do site. Imagens coladas do Word não vêm: use o botão Imagem
        (ou arraste a foto para dentro do texto).</p>
      <div class="field"><span>Publicado originalmente em (opcional): referência completa</span>
        <textarea id="src" style="min-height:70px" placeholder="Ex.: SOBRENOME, Nome. Título do texto. In: SOBRENOME, Nome (org.). Título da coletânea. Cidade: Editora, 2024. p. 10-20.">${esc(p.source || "")}</textarea></div>
      <div class="field"><span>Link da publicação original (opcional)</span><input id="srcu" value="${esc(p.sourceUrl || "")}" placeholder="https://..." /></div>
      <div class="field"><span>Situação</span>
        <select id="pub">
          <option value="1" ${p.published ? "selected" : ""}>Publicado no site</option>
          <option value="0" ${p.published ? "" : "selected"}>Rascunho (só a redação vê)</option>
        </select>
      </div>
      <p class="row-actions"><button class="btn btn-solid" id="save">Salvar</button><button class="btn btn-ghost light" id="cancel">Cancelar</button></p>
    `;
    const $ = (sel) => form.querySelector(sel);
    const editor = setupEditor(form, p.body, { images: true });
    form.addEventListener("input", () => (dirty = true));

    // Capa: envio do computador ou link colado, com prévia.
    const cover = $("#cv");
    const coverPrev = $("#cv-prev");
    const renderCover = () => {
      const url = cover.value.trim();
      coverPrev.innerHTML = url ? `<img src="${esc(CGC.coverImage(url, 720))}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith('Não foi possível abrir essa imagem. Confira o link.')" />` : "";
    };
    cover.addEventListener("input", renderCover);
    renderCover();
    $("#cv-btn").onclick = () => $("#cv-file").click();
    $("#cv-file").onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const url = await uploadImage(file, $("#cv-btn"));
      if (!url) return;
      cover.value = url;
      dirty = true;
      renderCover();
    };

    $("#cancel").onclick = () => {
      if (leaveForm()) postsView();
    };
    const save = $("#save");
    save.onclick = async () => {
      const title = $("#t").value.trim();
      if (!title) return alert("Dê um título ao texto.");
      const body = editor.html();
      const published = $("#pub").value === "1";
      if (published && !body.replace(/<(?!img)[^>]*>/g, "").trim()) return alert("O texto está vazio. Para guardar só o começo, salve como rascunho.");
      const sourceUrl = $("#srcu").value.trim();
      if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) return alert("O link da publicação original precisa começar com https://");
      const ok = await run(save, () => CGC.upsertPost({
        ...p,
        title,
        kind: $("#k").value,
        author: $("#a").value.trim(),
        publishedAt: $("#dt").value || today(),
        excerpt: $("#ex").value.trim(),
        coverUrl: cover.value.trim(),
        coverCaption: $("#cc").value.trim(),
        body,
        source: $("#src").value.trim(),
        sourceUrl,
        published,
      }));
      if (ok) {
        dirty = false;
        postsView();
      }
    };
    form.scrollIntoView({ behavior: "smooth" });
  }

  async function settings() {
    const s = CGC.settings();
    const email = await CGC.currentEmail();
    const legacy = CGC.legacyData();
    view.innerHTML = `
      <h1>Configurações</h1>
      <div class="field"><span>Instagram (URL)</span><input id="ig" value="${CGCUI.escapeHtml(s.instagram)}" /></div>
      <div class="field"><span>Handle</span><input id="igh" value="${CGCUI.escapeHtml(s.instagramHandle)}" /></div>
      <div class="field"><span>Facebook (URL)</span><input id="fb" value="${CGCUI.escapeHtml(s.facebook || "")}" /></div>
      <div class="field"><span>YouTube</span><input id="yt" value="${CGCUI.escapeHtml(s.youtube)}" /></div>
      <div class="field"><span>Canal do WhatsApp (URL)</span><input id="wa" value="${CGCUI.escapeHtml(s.whatsappChannel || "")}" /></div>
      <div class="field"><span>E-mail</span><input id="em" value="${CGCUI.escapeHtml(s.email)}" /></div>
      <div class="field"><span>Cidade (barra do topo)</span><input id="ct" value="${CGCUI.escapeHtml(s.city)}" /></div>
      <button class="btn btn-solid" id="save-s">Salvar canais</button>
      <h2 style="font-family:var(--display);margin-top:40px">Acesso da redação</h2>
      <p>Conectada como <strong>${CGCUI.escapeHtml(email)}</strong>. Novas pessoas da redação são cadastradas no painel do Supabase.</p>
      <div class="field"><span>Nova senha (mínimo 6 caracteres)</span><input id="pw" type="password" autocomplete="new-password" /></div>
      <button class="btn btn-ghost light" id="save-a">Trocar senha</button>
      <h2 style="font-family:var(--display);margin-top:40px">Backup do acervo</h2>
      ${legacy ? `<p class="warn">Este navegador tem dados salvos pela versão antiga do admin (${legacy.books.length} livros, ${legacy.contests.length} editais).
         <button class="btn btn-ghost light" id="mig">Enviar esses dados para o site</button></p>` : ""}
      <p><button class="btn btn-ghost light" id="exp">Exportar JSON</button>
         <label class="btn btn-ghost light">Importar JSON<input type="file" id="imp" accept="application/json" hidden /></label></p>
    `;
    const saveS = document.getElementById("save-s");
    saveS.onclick = async () => {
      const ok = await run(saveS, () => CGC.updateSettings({
        instagram: document.getElementById("ig").value.trim(),
        instagramHandle: document.getElementById("igh").value.trim(),
        facebook: document.getElementById("fb").value.trim(),
        youtube: document.getElementById("yt").value.trim(),
        whatsappChannel: document.getElementById("wa").value.trim(),
        email: document.getElementById("em").value.trim(),
        city: document.getElementById("ct").value.trim(),
      }));
      if (ok) alert("Canais atualizados.");
    };
    const saveA = document.getElementById("save-a");
    saveA.onclick = async () => {
      const pw = document.getElementById("pw").value;
      if (pw.length < 6) return alert("A senha precisa ter pelo menos 6 caracteres.");
      if (await run(saveA, () => CGC.changePassword(pw))) alert("Senha trocada.");
    };
    const mig = document.getElementById("mig");
    if (mig) {
      mig.onclick = async () => {
        if (!confirm("Isso substitui o acervo publicado pelos dados deste navegador. Continuar?")) return;
        if (await run(mig, () => CGC.replaceAll(legacy))) {
          CGC.clearLegacy();
          alert("Dados enviados.");
          show("dash");
        }
      };
    }
    document.getElementById("exp").onclick = () => {
      const blob = new Blob([CGC.exportJSON()], { type: "application/json" });
      const ael = document.createElement("a");
      ael.href = URL.createObjectURL(blob);
      ael.download = "cria-gueto-cria-acervo.json";
      ael.click();
    };
    document.getElementById("imp").onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        if (!confirm("Isso substitui todo o acervo publicado pelo conteúdo do arquivo. Continuar?")) return;
        if (await run(null, () => CGC.importJSON(reader.result))) {
          alert("Acervo importado.");
          show("dash");
        }
      };
      reader.readAsText(file);
    };
  }

  async function enter() {
    login.hidden = true;
    shell.hidden = false;
    // Com a sessão da redação, os textos vêm com os rascunhos.
    try {
      await CGC.refreshPosts();
    } catch (e) {
      CGC.postsError = e.message;
    }
    show("dash");
  }

  loginBtn.onclick = async () => {
    const u = document.getElementById("user").value;
    const p = document.getElementById("pass").value;
    loginBtn.disabled = true;
    err.textContent = "";
    try {
      if (await CGC.login(u, p)) enter();
      else err.textContent = "E-mail ou senha inválidos, ou conta sem acesso à redação.";
    } catch (e) {
      err.textContent = e.message;
    } finally {
      loginBtn.disabled = false;
    }
  };
  document.getElementById("pass").addEventListener("keydown", (e) => {
    if (e.key === "Enter") loginBtn.click();
  });
  document.querySelectorAll(".linkish").forEach((b) => {
    b.onclick = async () => {
      if (b.dataset.view === "out") {
        if (!leaveForm()) return;
        await CGC.logout();
        location.href = "index.html";
        return;
      }
      show(b.dataset.view);
    };
  });

  CGC.ready().then(async () => {
    if (!CGC.configured) {
      err.textContent = "Supabase não configurado: preencha js/config.js.";
      loginBtn.disabled = true;
      return;
    }
    if (await CGC.isAdmin()) enter();
  });
})();
