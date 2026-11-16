// Preloader: a logo aparece da esquerda para a direita, por cima de uma versão apagada dela, acompanhando o carregamento.
// Porcentagem e barra acompanham o carregamento real (página, dados do Supabase e imagens).
// Aparece uma vez por visita (sessão do navegador).
// Deve ser o primeiro elemento do <body>, para cobrir a página antes de ela aparecer.
(function () {
  const KEY = "cgc.preloaded";
  try {
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, "1");
  } catch (e) {}

  const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MIN_MS = reduced ? 500 : 2200; // duração mínima, para o desenho do logo ser visto
  const MAX_MS = 9000; // se algo travar, termina mesmo assim


  const root = document.createElement("div");
  root.className = "preloader";
  root.setAttribute("role", "progressbar");
  root.setAttribute("aria-label", "Carregando o site");
  root.setAttribute("aria-valuemin", "0");
  root.setAttribute("aria-valuemax", "100");
  root.innerHTML = `
    <div class="preloader-inner">
      <div class="preloader-mark" aria-hidden="true">
        <img class="preloader-ghost" src="assets/img/logo-cria-gueto-cria.webp" alt="" width="481" height="480" />
        <img class="preloader-logo" src="assets/img/logo-cria-gueto-cria.webp" alt="" width="481" height="480" />
      </div>
      <p class="preloader-pct"><span>0</span>%</p>
    </div>
    <p class="preloader-caption">Abrindo o acervo</p>
    <div class="preloader-bar"><span></span></div>`;
  document.body.prepend(root);
  document.documentElement.classList.add("is-preloading");

  const logo = root.querySelector(".preloader-logo");
  const pct = root.querySelector(".preloader-pct span");
  const bar = root.querySelector(".preloader-bar span");

  // "target" é o quanto já carregou de fato; enquanto espera, avança devagar até 90%.
  let target = 5;
  let goal = 5;
  let shown = 0;
  const start = performance.now();
  const bump = (v) => (target = Math.max(target, v));

  document.addEventListener("DOMContentLoaded", () => {
    bump(35);
    if (window.CGC) CGC.ready().then(() => bump(75));
  });
  window.addEventListener("load", () => bump(100));
  setTimeout(() => bump(100), MAX_MS);

  const clamp = (v, max = 100) => Math.max(0, Math.min(max, v));

  function render(p) {
    logo.style.clipPath = "inset(0 " + (100 - clamp(p)) + "% 0 0)"; // a logo se revela junto com a porcentagem
    pct.textContent = Math.round(p);
    bar.style.transform = "scaleX(" + p / 100 + ")";
    root.setAttribute("aria-valuenow", Math.round(p));
  }

  function tick(now) {
    goal = target >= 100 ? 100 : Math.max(target, Math.min(90, goal + 0.12));
    const want = Math.min(goal, ((now - start) / MIN_MS) * 100);
    shown += (want - shown) * 0.1;
    if (want === 100 && shown > 99.5) shown = 100;
    render(shown);
    if (shown < 100) requestAnimationFrame(tick);
    else finish();
  }

  function finish() {
    root.classList.add("is-done"); // a logo completa dá um leve pulo
    setTimeout(() => {
      document.documentElement.classList.remove("is-preloading"); // libera as animações do hero
      root.classList.add("is-leaving");
      setTimeout(() => root.remove(), 800);
    }, reduced ? 150 : 550);
  }

  requestAnimationFrame(tick);
})();
