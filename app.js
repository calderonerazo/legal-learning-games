/* LB Games — game engine.
   The item bank is loaded by index.html into window.LBG_BANCO (see banco/esquema.json).
   Optional artwork: set window.LBG_ASSETS = { img: { xw: "...", ... }, video: { h: "...", v: "..." } } before this file loads. */
const BANCO = window.LBG_BANCO;
const UNITS = {I:"Cosas mercantiles y empresa",II:"Empresa individual de responsabilidad limitada",III:"Quiebra y suspensión de pagos",IV:"Títulos valores",V:"Registro de Comercio"};
const ROUND = 10, SECONDS = 40;
let unit = "todas";

const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem("mej:" + k)); } catch { return null; } },
  set(k, v){ try { localStorage.setItem("mej:" + k, JSON.stringify(v)); } catch {} }
};
const pool = list => unit === "todas" ? list : list.filter(x => x.unidad === unit);

function showBest(){
  const b = store.get("best");
  if (b) { $("#best").hidden = false; $("#best-val").textContent = b + " pts"; }
}

/* ---------- a multiple-choice block, shared by hero and rounds ---------- */
function mcq(item, onDone, opts = {}){
  const box = el("div");
  const order = shuffle(item.opciones.map((t, i) => ({ t, ok: i === item.correcta })));
  const list = el("ul", { class: "opts" });
  const live = el("div", { "aria-live": "polite" });
  let answered = false;
  const answer = (btn, o) => {
    if (answered) return; answered = true;
    [...list.querySelectorAll("button")].forEach((b, i) => {
      b.disabled = true;
      if (order[i].ok) b.classList.add("is-ok");
      else if (b === btn) b.classList.add("is-bad");
      else b.classList.add("dim");
    });
    live.append(ruling(o ? o.ok : false, item.fundamento, item.explicacion, o ? null : "Se acabó el tiempo."));
    onDone && onDone(o ? o.ok : false);
  };
  order.forEach((o, i) => {
    const b = el("button", { class: "opt", type: "button" }, el("span", { class: "k", "aria-hidden": "true" }, "ABCD"[i]), o.t);
    b.addEventListener("click", () => answer(b, o));
    list.append(el("li", {}, b));
  });
  box.append(el("p", { class: "q" }, item.pregunta), list, live);
  box.timeout = () => answer(null, null);
  box.isAnswered = () => answered;
  return box;
}

function ruling(ok, art, why, note){
  return el("div", { class: "ruling enter" },
    el("p", { class: "verdict " + (ok ? "ok" : "bad") }, note || (ok ? "Correcto." : "No es la respuesta.")),
    el("p", { class: "art" }, art),
    el("p", { class: "why" }, why));
}

function playView(title, total){
  $("#view-home").hidden = true;
  const v = $("#view-play"); v.hidden = false; v.replaceChildren();
  const prog = el("i");
  const head = el("div", { class: "bar" },
    el("button", { class: "back", type: "button", onclick: () => { stopTimer(); renderHome(); window.scrollTo(0,0); } }, "Salir"),
    el("span", {}, title + (unit === "todas" ? "" : " · Unidad " + unit)));
  const stage = el("div");
  v.append(head, total ? el("div", { class: "progress", role: "progressbar", "aria-label": "Avance" }, prog) : "", stage);
  window.scrollTo(0, 0);
  return { stage, setProgress: (i) => { prog.style.width = (100 * i / total) + "%"; } };
}

/* ---------- timed rounds ---------- */
let tick = null;
const stopTimer = () => { if (tick) cancelAnimationFrame(tick); tick = null; };

function startRound(list, title){
  const qs = shuffle(list).slice(0, ROUND);
  const { stage, setProgress } = playView(title, qs.length);
  let i = 0, pts = 0, streak = 0, hits = 0; const misses = [];
  const step = () => {
    stopTimer(); setProgress(i);
    if (i >= qs.length) return finish();
    const item = qs[i];
    const tbar = el("i"); const timer = el("div", { class: "timer", "aria-hidden": "true" }, tbar);
    const meta = el("p", { class: "meta" }, "Pregunta " + (i + 1) + " de " + qs.length + " · " + pts + " pts", streak > 1 ? el("span", { class: "streak" }, " · racha de " + streak) : "");
    const next = el("button", { class: "next", type: "button", hidden: true, onclick: () => { i++; step(); } }, i + 1 < qs.length ? "Siguiente pregunta" : "Ver resultado");
    const t0 = performance.now();
    const block = mcq(item, ok => {
      stopTimer();
      const left = Math.max(0, SECONDS - (performance.now() - t0) / 1000);
      if (ok) { hits++; streak++; pts += 100 + Math.round(left * 2) + (streak > 1 ? 25 * (streak - 1) : 0); }
      else { streak = 0; misses.push(item); }
      next.hidden = false; next.focus({ preventScroll: true });
    });
    stage.replaceChildren(timer, el("div", { class: "card" }, meta, block, next));
    const run = () => {
      const left = 1 - (performance.now() - t0) / (SECONDS * 1000);
      tbar.style.width = Math.max(0, left * 100) + "%";
      if (left <= 0) { if (!block.isAnswered()) block.timeout(); return; }
      tick = requestAnimationFrame(run);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) tick = requestAnimationFrame(run);
  };
  const finish = () => {
    const best = store.get("best") || 0; const record = pts > best;
    if (record) store.set("best", pts);
    const card = el("div", { class: "card" },
      el("p", { class: "meta" }, title + " terminada"),
      coin(), el("p", { class: "score" }, String(pts), el("small", {}, " pts")),
      el("p", {}, hits + " de " + qs.length + " correctas" + (record ? ". Es su mejor ronda en este navegador." : ".")));
    if (misses.length) {
      card.append(el("h2", { style: "margin-top:18px" }, "Para repasar"));
      card.append(el("ul", { class: "review" }, misses.map(q => el("li", {},
        el("div", { class: "rq" }, q.pregunta), el("div", { class: "ra" }, q.opciones[q.correcta]), el("div", { class: "rf" }, q.fundamento)))));
    }
    card.append(el("button", { class: "next", type: "button", onclick: () => startRound(list, title) }, "Jugar otra ronda"),
                el("button", { class: "ghost", type: "button", onclick: renderHome }, "Volver a los juegos"));
    stage.replaceChildren(card); setProgress(qs.length); showBest();
  };
  step();
}

/* ---------- vigencia ---------- */
function startVigencia(list){
  const qs = shuffle(list).slice(0, ROUND);
  const { stage, setProgress } = playView("Desafío de vigencia", qs.length);
  let i = 0, hits = 0; const misses = [];
  const step = () => {
    setProgress(i);
    if (i >= qs.length) {
      const card = el("div", { class: "card" }, el("p", { class: "meta" }, "Desafío terminado"),
        coin(), el("p", { class: "score" }, hits + "/" + qs.length), el("p", {}, hits === qs.length ? "Ninguna norma derogada se le escapó." : "Revise las que fallaron antes de citarlas en un examen."));
      if (misses.length) card.append(el("ul", { class: "review" }, misses.map(q => el("li", {}, el("div", { class: "rq" }, q.pregunta), el("div", { class: "ra" }, q.opciones[q.correcta]), el("div", { class: "rf" }, q.fundamento)))));
      card.append(el("button", { class: "next", type: "button", onclick: () => startVigencia(list) }, "Jugar otra vez"), el("button", { class: "ghost", type: "button", onclick: renderHome }, "Volver a los juegos"));
      return stage.replaceChildren(card);
    }
    const q = qs[i];
    const next = el("button", { class: "next", type: "button", hidden: true, onclick: () => { i++; step(); } }, i + 1 < qs.length ? "Siguiente norma" : "Ver resultado");
    const live = el("div", { "aria-live": "polite" });
    const list2 = el("ul", { class: "opts" });
    q.opciones.forEach((t, k) => {
      const b = el("button", { class: "opt", type: "button" }, el("span", { class: "k", "aria-hidden": "true" }, "ABC"[k]), t);
      b.addEventListener("click", () => {
        const ok = k === q.correcta; if (ok) hits++; else misses.push(q);
        [...list2.querySelectorAll("button")].forEach((x, j) => { x.disabled = true; x.classList.add(j === q.correcta ? "is-ok" : j === k ? "is-bad" : "dim"); });
        live.append(ruling(ok, q.fundamento, q.explicacion)); next.hidden = false; next.focus({ preventScroll: true });
      });
      list2.append(el("li", {}, b));
    });
    stage.replaceChildren(el("div", { class: "card" }, el("p", { class: "meta" }, "Norma " + (i + 1) + " de " + qs.length + " · Unidad " + q.unidad),
      el("p", { class: "q" }, q.pregunta), list2, live, next));
  };
  step();
}

/* ---------- casos en escalada ---------- */
function pickCase(cases){
  if (cases.length === 1) return playCase(cases[0]);
  const { stage } = playView("Caso en escalada", 0);
  stage.replaceChildren(el("p", { class: "sub" }, "Elija el expediente."), el("div", { class: "case-list" }, cases.map(c =>
    el("button", { class: "game", type: "button", onclick: () => playCase(c) },
      el("span", { class: "gname" }, c.titulo), el("span", { class: "gdesc" }, "Unidad " + c.unidad + " · " + c.pasos.length + " decisiones"),
      el("span", { class: "gcount" }, el("b", {}, String(c.pasos.length)), "pasos")))));
}

function playCase(c){
  const { stage, setProgress } = playView(c.titulo, c.pasos.length);
  let i = 0, hits = 0;
  const step = () => {
    setProgress(i);
    if (i >= c.pasos.length) {
      const msg = hits === c.pasos.length ? "Estrategia impecable: cada decisión tiene su fundamento." : hits >= c.pasos.length - 1 ? "Buena estrategia. Revise la decisión que falló." : "Su cliente necesita otra estrategia. Repase el caso.";
      return stage.replaceChildren(el("div", { class: "card" }, el("p", { class: "meta" }, "Caso cerrado"),
        coin(), el("p", { class: "score" }, hits + "/" + c.pasos.length), el("p", {}, msg),
        el("button", { class: "next", type: "button", onclick: () => playCase(c) }, "Repetir el caso"),
        el("button", { class: "ghost", type: "button", onclick: renderHome }, "Volver a los juegos")));
    }
    const p = c.pasos[i];
    const order = shuffle(p.opciones);
    const live = el("div", { "aria-live": "polite" });
    const list = el("ul", { class: "opts" });
    const next = el("button", { class: "next", type: "button", hidden: true, onclick: () => { i++; step(); } }, i + 1 < c.pasos.length ? "Continuar con el caso" : "Cerrar el caso");
    order.forEach((o, k) => {
      const b = el("button", { class: "opt", type: "button" }, el("span", { class: "k", "aria-hidden": "true" }, "ABC"[k]), o.t);
      b.addEventListener("click", () => {
        if (o.ok) hits++;
        [...list.querySelectorAll("button")].forEach((x, j) => { x.disabled = true; x.classList.add(order[j].ok ? "is-ok" : x === b ? "is-bad" : "dim"); });
        const right = order.find(x => x.ok);
        live.append(ruling(o.ok, p.fundamento, o.ok ? o.r : o.r + " La decisión acertada era: " + right.t + "."));
        next.hidden = false; next.focus({ preventScroll: true });
      });
      list.append(el("li", {}, b));
    });
    stage.replaceChildren(el("div", { class: "card" },
      i === 0 ? el("p", { class: "context" }, c.contexto) : "",
      el("p", { class: "meta" }, "Decisión " + (i + 1) + " de " + c.pasos.length),
      el("p", { class: "situ" }, p.situacion), el("p", { class: "q" }, p.pregunta), list, live, next));
  };
  step();
}


/* ================= shared extras ================= */
const COLORS = { green:"#1F5A47", brass:"#A87C26", slate:"#2F5D8C", plum:"#6E3E6A", teal:"#1C7C7D" };
const ICONS = {
  ronda:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/></svg>',
  art:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5.5C14.3 4 13 3.5 11.6 3.5 9.7 3.5 8.5 4.7 8.5 6.2c0 3.6 7 2.6 7 6.6 0 1.4-1 2.4-2.3 2.8M9 18.5c.7 1.5 2 2 3.4 2 1.9 0 3.1-1.2 3.1-2.7 0-3.6-7-2.6-7-6.6 0-1.4 1-2.4 2.3-2.8"/></svg>',
  caso:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 12h18"/></svg>',
  vig:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-5"/></svg>',
  xw:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="6" height="6"/><rect x="9" y="3" width="6" height="6"/><rect x="9" y="9" width="6" height="6"/><rect x="9" y="15" width="6" height="6"/><rect x="15" y="9" width="6" height="6"/></svg>',
  ws:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20M7.5 10h5"/></svg>',
  mem:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="10" height="14" rx="2"/><path d="M15 6.5l4 1.1a2 2 0 0 1 1.4 2.4l-2.4 9a2 2 0 0 1-2.4 1.4L13 19.8"/></svg>',
  guess:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19h3M10.5 19h3M17 19h3M6 13l3-8 3 8M7 10.5h4"/></svg>',
  order:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1V9M3.5 15.5c.5-1 2.5-1 2.5.3 0 1-2.5 1.7-2.5 3.2H6"/></svg>',
};
const norm = s => s.replace(/ñ/gi, "#").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/#/g, "Ñ");
const doneBtns = (again, againLabel) => [
  el("button", { class: "next", type: "button", onclick: again }, againLabel),
  el("button", { class: "ghost", type: "button", onclick: () => { renderHome(); window.scrollTo(0,0); } }, "Volver a los juegos")];
const glossPool = (maxLen = 99) => pool(BANCO.glosario).filter(g => g.palabra.length <= maxLen);

function confetti(){
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = el("canvas", { class: "confetti", "aria-hidden": "true" }); document.body.append(c);
  const W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio, ctx = c.getContext("2d");
  const cols = Object.values(COLORS);
  const ps = Array.from({ length: 90 }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 18 * devicePixelRatio, vy: (-Math.random() * 16 - 6) * devicePixelRatio, s: (5 + Math.random() * 7) * devicePixelRatio, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.floor(Math.random() * cols.length)] }));
  const t0 = performance.now();
  const frame = t => {
    ctx.clearRect(0, 0, W, H);
    ps.forEach(p => { p.vy += .55 * devicePixelRatio; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); ctx.restore(); });
    if (t - t0 < 1800) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

/* ================= home (tiles) ================= */
function renderHome(){
  stopTimer();
  $("#view-play").hidden = true; $("#view-home").hidden = false;
  const sample = BANCO.preguntas.find(q => q.id === "U4-02") || BANCO.preguntas[0];
  $("#hero-q").replaceChildren(mcq(sample));
  const f = $("#filter"); f.replaceChildren();
  [["todas","Todas"],...Object.keys(UNITS).map(u => [u, "Unidad " + u])].forEach(([v, label]) => {
    f.append(el("button", { class: "chip", type: "button", "aria-pressed": String(unit === v), onclick: () => { unit = v; renderHome(); } }, label));
  });
  const rapid = pool(BANCO.preguntas), art = rapid.filter(q => q.tipo === "articulo");
  const vig = pool(BANCO.vigencia), cases = pool(BANCO.casos), gl = pool(BANCO.glosario), sq = pool(BANCO.secuencias);
  const tile = (key, color, name, desc, n, word, go, min = 1, wide = false) => {
    const b = el("button", { class: "tile" + (wide ? " wide" : ""), type: "button", style: "--c:" + color, disabled: n < min, onclick: go });
    const ico = el("span", { class: "ico", "aria-hidden": "true" }); ico.innerHTML = ICONS[key];
    const src = (window.LBG_ASSETS && LBG_ASSETS.img && LBG_ASSETS.img[key]) || "";
    const art = src ? el("span", { class: "art", "aria-hidden": "true", style: "--d:-" + (Math.random() * 4).toFixed(1) + "s" }, el("img", { src, alt: "", decoding: "async" })) : null;
    const txt = el("span", { class: "txt" }, el("span", { class: "tname" }, name), el("span", { class: "tdesc" }, n >= min ? desc : "Aún no hay material suficiente de esta unidad."));
    if (!art) { ico.style.display = "grid"; ico.style.margin = "14px 13px 0"; }
    b.append(art || ico, ...(wide ? [txt] : [...txt.childNodes]), el("span", { class: "tcount" }, n + " " + word));
    return b;
  };
  const g = $("#games"); g.replaceChildren(
    el("h3", { class: "group-title" }, "Juegos de palabras"),
    el("div", { class: "tiles" },
      tile("xw", COLORS.green, "Crucigrama", "Resuelva las pistas; cada palabra cruzada trae su artículo.", gl.length, "términos", () => startCrossword(), 4),
      tile("ws", COLORS.brass, "Sopa de letras", "Lea la pista y encuentre la respuesta escondida en la cuadrícula.", gl.length, "términos", () => startWordSearch(), 4),
      tile("mem", COLORS.plum, "Memoria", "Voltee cartas y una cada término con su definición.", gl.length, "términos", () => startMemory(), 4),
      tile("guess", COLORS.slate, "Adivina el término", "Una pista, letras ocultas y seis oportunidades.", gl.length, "términos", () => startGuess(), 1),
      tile("order", COLORS.teal, "Ordena los pasos", "Ponga en orden el procedimiento, como lo manda la ley.", sq.length, sq.length === 1 ? "proceso" : "procesos", () => pickSequence(sq), 1, false)),
    el("h3", { class: "group-title" }, "Juegos de razonamiento"),
    el("div", { class: "tiles" },
      tile("ronda", COLORS.green, "Ronda rápida", SECONDS + " segundos por pregunta. Las rachas suman puntos.", rapid.length, "preguntas", () => startRound(rapid, "Ronda rápida")),
      tile("art", COLORS.slate, "¿Qué artículo aplica?", "Un hecho breve y cuatro normas.", art.length, "hechos", () => startRound(art, "¿Qué artículo aplica?")),
      tile("caso", COLORS.plum, "Caso en escalada", "Usted es el abogado: cada decisión cuenta.", cases.length, cases.length === 1 ? "caso" : "casos", () => pickCase(cases)),
      tile("vig", COLORS.brass, "Desafío de vigencia", "¿Vigente, derogada o en prórroga?", vig.length, "normas", () => startVigencia(vig))));
  const u = $("#units"); u.replaceChildren();
  Object.entries(UNITS).forEach(([k, name]) => {
    const n = BANCO.preguntas.filter(q => q.unidad === k).length, t = BANCO.glosario.filter(q => q.unidad === k).length;
    u.append(el("div", { class: "unit-row" }, el("span", {}, "Unidad " + k + ": " + name), el("span", {}, n + " preguntas · " + t + " términos")));
  });
  showBest(); enableTilt(); heroVideo();
}

/* ================= crossword ================= */
function layoutCrossword(entries, maxCols){
  const key = (r, c) => r + "," + c;
  const g = new Map(), placed = [];
  let b = { r0: 0, r1: 0, c0: 0, c1: 0 };
  const put = (e, r, c, d) => {
    for (let k = 0; k < e.palabra.length; k++) g.set(key(r + (d ? k : 0), c + (d ? 0 : k)), e.palabra[k]);
    placed.push({ e, r, c, d });
    b = { r0: Math.min(b.r0, r), c0: Math.min(b.c0, c), r1: Math.max(b.r1, r + (d ? e.palabra.length - 1 : 0)), c1: Math.max(b.c1, c + (d ? 0 : e.palabra.length - 1)) };
  };
  const score = (w, r, c, d) => {
    if (g.has(key(r - (d ? 1 : 0), c - (d ? 0 : 1)))) return -1;
    if (g.has(key(r + (d ? w.length : 0), c + (d ? 0 : w.length)))) return -1;
    let inter = 0;
    for (let k = 0; k < w.length; k++) {
      const rr = r + (d ? k : 0), cc = c + (d ? 0 : k), ch = g.get(key(rr, cc));
      if (ch) { if (ch !== w[k]) return -1; inter++; }
      else if (d ? (g.has(key(rr, cc - 1)) || g.has(key(rr, cc + 1))) : (g.has(key(rr - 1, cc)) || g.has(key(rr + 1, cc)))) return -1;
    }
    if (inter === w.length) return -1;
    const c0 = Math.min(b.c0, c), c1 = Math.max(b.c1, c + (d ? 0 : w.length - 1));
    if (c1 - c0 + 1 > maxCols) return -1;
    return inter;
  };
  put(entries[0], 0, 0, 0);
  for (const e of entries.slice(1)) {
    const w = e.palabra, cands = [];
    for (const p of placed) for (let i = 0; i < p.e.palabra.length; i++) for (let j = 0; j < w.length; j++) {
      if (p.e.palabra[i] !== w[j]) continue;
      const d = p.d ? 0 : 1, r = p.d ? p.r + i : p.r - j, c = p.d ? p.c - j : p.c + i, s = score(w, r, c, d);
      if (s > 0) cands.push({ r, c, d, s });
    }
    if (cands.length) { const top = Math.max(...cands.map(x => x.s)); const pick = shuffle(cands.filter(x => x.s === top))[0]; put(e, pick.r, pick.c, pick.d); }
  }
  return { placed, rows: b.r1 - b.r0 + 1, cols: b.c1 - b.c0 + 1, r0: b.r0, c0: b.c0 };
}

function startCrossword(){
  const pick = shuffle(glossPool(11)).slice(0, 9);
  if (pick.length < 4) return renderHome();
  const maxCols = innerWidth < 420 ? 11 : 13;
  let best = null;
  for (let t = 0; t < 60; t++) {
    const order = shuffle(pick).sort((a, b) => b.palabra.length - a.palabra.length);
    const L = layoutCrossword(order, maxCols);
    if (!best || L.placed.length > best.placed.length || (L.placed.length === best.placed.length && L.rows * L.cols < best.rows * best.cols)) best = L;
  }
  const words = best.placed.map(p => ({ ...p, r: p.r - best.r0, c: p.c - best.c0 }));
  words.sort((a, b) => a.r - b.r || a.c - b.c);
  const starts = new Map(); let n = 0;
  words.forEach(w => { const k = w.r + "," + w.c; if (!starts.has(k)) starts.set(k, ++n); w.n = starts.get(k); });
  const cellWords = new Map(), sol = new Map();
  words.forEach((w, wi) => { for (let k = 0; k < w.e.palabra.length; k++) { const key = (w.r + (w.d ? k : 0)) + "," + (w.c + (w.d ? 0 : k)); sol.set(key, w.e.palabra[k]); (cellWords.get(key) || cellWords.set(key, []).get(key)).push(wi); } });

  const { stage } = playView("Crucigrama", 0);
  const cs = Math.min(36, Math.floor((Math.min(innerWidth, 680) - 70) / best.cols));
  const now = el("p", { class: "xw-clue-now", "aria-live": "polite" }, "Toque una casilla o una pista para empezar.");
  const grid = el("div", { class: "xw", style: `--cs:${cs}px;grid-template-columns:repeat(${best.cols},var(--cs))` });
  const inputs = new Map();
  let active = 0, solvedCount = 0, hints = 0;
  for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) {
    const key = r + "," + c;
    if (!sol.has(key)) { grid.append(el("div", { class: "cell", "aria-hidden": "true" })); continue; }
    const inp = el("input", { type: "text", maxlength: "2", inputmode: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-label": "Fila " + (r + 1) + ", columna " + (c + 1) });
    inp.dataset.key = key; inputs.set(key, inp);
    const cell = el("div", { class: "cell" }, inp);
    if (starts.has(key)) cell.append(el("span", { class: "n" }, String(starts.get(key))));
    grid.append(cell);
  }
  const cellsOf = wi => { const w = words[wi]; return Array.from(w.e.palabra, (_, k) => (w.r + (w.d ? k : 0)) + "," + (w.c + (w.d ? 0 : k))); };
  const clueLis = [];
  const setActive = (wi, focusKey) => {
    active = wi;
    inputs.forEach(i => i.classList.remove("inword"));
    cellsOf(wi).forEach(k => inputs.get(k).classList.add("inword"));
    const w = words[wi];
    now.replaceChildren(el("b", {}, w.n + (w.d ? " vertical" : " horizontal")), w.e.pista + " (" + w.e.palabra.length + ")");
    const target = focusKey || cellsOf(wi).find(k => !inputs.get(k).value) || cellsOf(wi)[0];
    inputs.get(target).focus({ preventScroll: true });
  };
  const checkWord = wi => {
    if (clueLis[wi].classList.contains("done")) return;
    if (cellsOf(wi).every(k => inputs.get(k).value === sol.get(k))) {
      clueLis[wi].classList.add("done"); clueLis[wi].append(el("small", {}, "✓ " + words[wi].e.termino + " · " + words[wi].e.fundamento));
      cellsOf(wi).forEach(k => { const x = inputs.get(k); x.classList.remove("wrong"); x.classList.add("good"); });
      if (++solvedCount === words.length) finish();
    }
  };
  inputs.forEach((inp, key) => {
    inp.addEventListener("focus", () => { const ws = cellWords.get(key); if (!ws.includes(active)) setActive(ws[0], key); });
    inp.addEventListener("click", () => { const ws = cellWords.get(key); if (ws.length > 1 && ws.includes(active) && document.activeElement === inp && inp.dataset.tapped) setActive(ws.find(x => x !== active), key); inp.dataset.tapped = "1"; });
    inp.addEventListener("blur", () => delete inp.dataset.tapped);
    inp.addEventListener("input", () => {
      const v = norm(inp.value).replace(/[^A-ZÑ]/g, "").slice(-1); inp.value = v; inp.classList.remove("wrong");
      cellWords.get(key).forEach(checkWord);
      if (v) { const cl = cellsOf(active), i = cl.indexOf(key); if (i > -1 && i < cl.length - 1) inputs.get(cl[i + 1]).focus({ preventScroll: true }); }
    });
    inp.addEventListener("keydown", ev => {
      const cl = cellsOf(active), i = cl.indexOf(key);
      if (ev.key === "Backspace" && !inp.value && i > 0) { ev.preventDefault(); const p = inputs.get(cl[i - 1]); p.value = ""; p.classList.remove("good"); p.focus(); }
      const [r, c] = key.split(",").map(Number);
      const mv = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[ev.key];
      if (mv) { const t = inputs.get((r + mv[0]) + "," + (c + mv[1])); if (t) { ev.preventDefault(); t.focus(); } }
    });
  });
  const clues = el("div", { class: "clues" });
  [[0, "Horizontales"], [1, "Verticales"]].forEach(([d, label]) => {
    const ol = el("ol");
    words.forEach((w, wi) => { if (w.d !== d) return; const li = el("li", { tabindex: "0", onclick: () => setActive(wi) }, el("b", {}, String(w.n)), w.e.pista + " (" + w.e.palabra.length + ")"); li.addEventListener("keydown", e => { if (e.key === "Enter") setActive(wi); }); clueLis[wi] = li; ol.append(li); });
    if (ol.children.length) clues.append(el("h3", {}, label), ol);
  });
  const status = el("p", { class: "meta", "aria-live": "polite" });
  const check = () => {
    let wrong = 0; inputs.forEach((i, k) => { if (i.value && i.value !== sol.get(k)) { i.classList.add("wrong"); wrong++; } });
    status.textContent = wrong ? wrong + " letra" + (wrong > 1 ? "s" : "") + " por corregir (en rojo)." : "Todo lo escrito está bien. Siga.";
  };
  const reveal = () => {
    const k = cellsOf(active).find(k => inputs.get(k).value !== sol.get(k)); if (!k) return;
    const i = inputs.get(k); i.value = sol.get(k); i.classList.remove("wrong"); hints++; cellWords.get(k).forEach(checkWord); i.focus();
  };
  const finish = () => {
    confetti();
    stage.prepend(el("div", { class: "card", style: "margin-bottom:14px" },
      el("p", { class: "meta" }, "Crucigrama resuelto"), coin(), el("p", { class: "score" }, words.length + "/" + words.length),
      el("p", {}, hints ? "Usó " + hints + " pista" + (hints > 1 ? "s" : "") + " de letra." : "Sin pistas. Excelente."), ...doneBtns(startCrossword, "Otro crucigrama")));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  stage.replaceChildren(el("div", { class: "card" }, now, grid, status,
    el("div", { class: "row-btns" }, el("button", { class: "ghost", type: "button", onclick: check }, "Comprobar"), el("button", { class: "ghost", type: "button", onclick: reveal }, "Revelar letra")),
    clues));
}

/* ================= word search ================= */
const WS_COLORS = ["#1F5A47", "#A87C26", "#2F5D8C", "#6E3E6A", "#1C7C7D", "#7A6A2E", "#3E6E8C", "#5B4A8A"];
function startWordSearch(){
  const size = innerWidth < 380 ? 10 : 12;
  const pick = shuffle(glossPool(size)).slice(0, size === 10 ? 6 : 8);
  if (pick.length < 4) return renderHome();
  const dirs = [[0, 1], [1, 0], [1, 1], [-1, 1]];
  let grid, placed;
  for (let attempt = 0; attempt < 30; attempt++) {
    grid = Array.from({ length: size }, () => Array(size).fill(null)); placed = [];
    for (const e of pick.slice().sort((a, b) => b.palabra.length - a.palabra.length)) {
      const w = e.palabra;
      for (let t = 0; t < 300; t++) {
        const [dr, dc] = dirs[Math.floor(Math.random() * dirs.length)];
        const r = Math.floor(Math.random() * size), c = Math.floor(Math.random() * size);
        const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
        if (er < 0 || er >= size || ec >= size) continue;
        let ok = true; for (let k = 0; k < w.length; k++) { const ch = grid[r + dr * k][c + dc * k]; if (ch && ch !== w[k]) { ok = false; break; } }
        if (!ok) continue;
        for (let k = 0; k < w.length; k++) grid[r + dr * k][c + dc * k] = w[k];
        placed.push({ e, r, c, dr, dc }); break;
      }
    }
    if (placed.length === pick.length) break;
  }
  const filler = "AAAEEEOOOIISSRRNNLLDDTTCCUUMMPBGVHFQZJYÑ";
  for (const row of grid) for (let c = 0; c < size; c++) if (!row[c]) row[c] = filler[Math.floor(Math.random() * filler.length)];

  const { stage } = playView("Sopa de letras", 0);
  const cs = Math.min(34, Math.floor((Math.min(innerWidth, 680) - 70 - (size - 1) * 3) / size));
  const box = el("div", { class: "ws", style: `--cs:${cs}px;grid-template-columns:repeat(${size},var(--cs))`, role: "grid", "aria-label": "Sopa de letras" });
  const spans = [];
  grid.forEach((row, r) => row.forEach((ch, c) => { const s = el("span", { "data-r": r, "data-c": c }, ch); spans.push(s); box.append(s); }));
  const at = (r, c) => spans[r * size + c];
  const svgNS = "http://www.w3.org/2000/svg";
  const wrap = el("div", { style: "position:relative;width:max-content;margin:0 auto" }, box);
  const ov = document.createElementNS(svgNS, "svg"); ov.setAttribute("style", "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible"); wrap.append(ov);
  const list = el("ul", { class: "ws-list" });
  const found = new Set();
  const items = placed.map((p, i) => {
    const li = el("li", {}, el("i"), el("span", {}, p.e.pista, el("span", { class: "w" }, " " + "_ ".repeat(p.e.palabra.length).trim() + " (" + p.e.palabra.length + ")")));
    list.append(li); return li;
  });
  const status = el("p", { class: "meta", "aria-live": "polite" }, "Arrastre sobre la palabra, o toque su primera y su última letra.");
  let start = null, pending = null, path = [];
  const cellFrom = ev => { const t = document.elementFromPoint(ev.clientX, ev.clientY); return t && t.parentNode === box ? t : null; };
  const line = (a, b) => {
    const r1 = +a.dataset.r, c1 = +a.dataset.c, r2 = +b.dataset.r, c2 = +b.dataset.c, dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1), n = Math.max(Math.abs(r2 - r1), Math.abs(c2 - c1));
    if (!(r1 === r2 || c1 === c2 || Math.abs(r2 - r1) === Math.abs(c2 - c1))) return [];
    return Array.from({ length: n + 1 }, (_, k) => at(r1 + dr * k, c1 + dc * k));
  };
  const paint = cells => { spans.forEach(s => s.classList.remove("sel")); cells.forEach(s => s.classList.add("sel")); };
  const evaluate = cells => {
    paint([]);
    if (cells.length < 2) return;
    const word = cells.map(s => s.textContent).join(""), rev = word.split("").reverse().join("");
    const i = placed.findIndex((p, k) => !found.has(k) && (p.e.palabra === word || p.e.palabra === rev) && cells.length === p.e.palabra.length);
    if (i < 0) { status.textContent = "«" + word + "» no es una de las respuestas."; return; }
    found.add(i);
    const col = WS_COLORS[i % WS_COLORS.length], a = cells[0], z = cells[cells.length - 1];
    const ln = document.createElementNS(svgNS, "line");
    const cx = s => s.offsetLeft + s.offsetWidth / 2, cy = s => s.offsetTop + s.offsetHeight / 2;
    Object.entries({ x1: cx(a), y1: cy(a), x2: cx(z), y2: cy(z), stroke: col, "stroke-width": cs * .78, "stroke-linecap": "round", "stroke-opacity": ".28" }).forEach(([k, v]) => ln.setAttribute(k, v));
    ov.append(ln);
    const li = items[i]; li.classList.add("done"); li.querySelector("i").style.background = col;
    li.querySelector(".w").textContent = " " + placed[i].e.termino;
    li.children[1].append(el("small", {}, placed[i].e.fundamento));
    status.textContent = "¡Encontrada: " + placed[i].e.termino + "! Le faltan " + (placed.length - found.size) + ".";
    if (found.size === placed.length) {
      confetti(); status.textContent = "Encontró todas las respuestas.";
      stage.prepend(el("div", { class: "card", style: "margin-bottom:14px" }, el("p", { class: "meta" }, "Sopa de letras resuelta"), coin(), el("p", { class: "score" }, placed.length + "/" + placed.length), ...doneBtns(startWordSearch, "Otra sopa de letras")));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  box.addEventListener("pointerdown", ev => { const s = cellFrom(ev); if (!s) return; ev.preventDefault(); box.setPointerCapture(ev.pointerId); start = s; path = [s]; paint(path); });
  box.addEventListener("pointermove", ev => { if (!start) return; const s = cellFrom(ev); if (s) { path = line(start, s); paint(path.length ? path : [start]); } });
  box.addEventListener("pointerup", ev => {
    if (!start) return; const s = cellFrom(ev) || path[path.length - 1] || start;
    if (s === start) { // tap mode
      if (pending && pending !== s) { const cells = line(pending, s); pending.classList.remove("start"); pending = null; evaluate(cells); }
      else { if (pending) pending.classList.remove("start"); pending = s; s.classList.add("start"); paint([]); }
    } else { if (pending) { pending.classList.remove("start"); pending = null; } evaluate(line(start, s)); }
    start = null;
  });
  stage.replaceChildren(el("div", { class: "card" }, wrap, status, list));
}

/* ================= memory ================= */
function startMemory(){
  const pairs = shuffle(glossPool()).slice(0, 6);
  if (pairs.length < 4) return renderHome();
  const { stage } = playView("Memoria", 0);
  const cards = shuffle(pairs.flatMap((p, i) => [{ i, t: p.termino, term: true }, { i, t: p.corta, term: false }]));
  let open = [], moves = 0, matched = 0, lock = false;
  const stats = el("div", { class: "mem-stats" }, el("span", {}, "Movimientos: 0"), el("span", {}, "Parejas: 0/" + pairs.length));
  const toast = el("p", { class: "toast", "aria-live": "polite" });
  const grid = el("div", { class: "mem" });
  const upd = () => { stats.children[0].textContent = "Movimientos: " + moves; stats.children[1].textContent = "Parejas: " + matched + "/" + pairs.length; };
  cards.forEach(cd => {
    const b = el("button", { class: "mcard", type: "button", "aria-label": "Carta oculta" },
      el("span", { class: "in" }, el("span", { class: "f", "aria-hidden": "true" }), el("span", { class: "b" + (cd.term ? " term" : "") }, cd.t)));
    b.addEventListener("click", () => {
      if (lock || b.classList.contains("open") || b.classList.contains("done")) return;
      b.classList.add("open"); b.setAttribute("aria-label", cd.t); open.push([b, cd]);
      if (open.length < 2) return;
      moves++; const [[b1, c1], [b2, c2]] = open; open = [];
      if (c1.i === c2.i) {
        [b1, b2].forEach(x => { x.classList.remove("open"); x.classList.add("done"); }); matched++;
        const p = pairs[c1.i]; toast.textContent = p.termino + ": " + p.pista + " (" + p.fundamento + ")";
        if (matched === pairs.length) {
          confetti();
          stage.prepend(el("div", { class: "card", style: "margin-bottom:14px" }, el("p", { class: "meta" }, "Memoria completa"), coin(), el("p", { class: "score" }, String(moves), el("small", {}, " movimientos")),
            el("p", {}, moves <= pairs.length + 2 ? "Memoria impecable." : "Repita para bajar sus movimientos."), ...doneBtns(startMemory, "Jugar otra vez")));
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else { lock = true; setTimeout(() => { [b1, b2].forEach(x => { x.classList.remove("open"); x.setAttribute("aria-label", "Carta oculta"); }); lock = false; }, 950); }
      upd();
    });
    grid.append(b);
  });
  stage.replaceChildren(el("div", { class: "card" }, el("p", { class: "sub", style: "margin-top:0" }, "Una cada término con su definición."), stats, grid, toast));
}

/* ================= guess the term ================= */
function startGuess(){
  const words = shuffle(glossPool()).slice(0, 5);
  if (!words.length) return renderHome();
  const { stage, setProgress } = (() => { const v = playView("Adivina el término", words.length); return v; })();
  let i = 0, won = 0;
  const LIVES = 6;
  const step = () => {
    setProgress(i);
    if (i >= words.length) {
      if (won === words.length) confetti();
      return stage.replaceChildren(el("div", { class: "card" }, el("p", { class: "meta" }, "Ronda terminada"), coin(), el("p", { class: "score" }, won + "/" + words.length),
        el("ul", { class: "review" }, words.map(w => el("li", {}, el("div", { class: "ra" }, w.termino), el("div", { class: "rq" }, w.pista), el("div", { class: "rf" }, w.fundamento)))), ...doneBtns(startGuess, "Otra ronda")));
    }
    const w = words[i], target = w.palabra; const got = new Set(); let errors = 0, over = false;
    const blanks = el("div", { class: "blanks", "aria-live": "polite" });
    const lives = el("div", { class: "lives", "aria-label": "Oportunidades" }, Array.from({ length: LIVES }, () => el("i")));
    const live = el("div", { "aria-live": "polite" });
    const next = el("button", { class: "next", type: "button", hidden: true, onclick: () => { i++; step(); } }, i + 1 < words.length ? "Siguiente término" : "Ver resultado");
    const draw = (reveal) => blanks.replaceChildren(...Array.from(target, ch => el("span", { class: reveal && !got.has(ch) ? "miss" : "" }, got.has(ch) || reveal ? ch : "")));
    const kbd = el("div", { class: "kbd" });
    const end = ok => { over = true; if (ok) won++; draw(true); kbd.querySelectorAll("button").forEach(b => b.disabled = true); live.append(ruling(ok, w.fundamento, w.termino + ": " + w.pista + ".", ok ? "¡Lo adivinó!" : "Era «" + w.termino + "».")); next.hidden = false; next.focus({ preventScroll: true }); };
    "QWERTYUIOPASDFGHJKLÑZXCVBNM".split("").forEach(ch => {
      const b = el("button", { type: "button", "aria-label": "Letra " + ch }, ch);
      b.addEventListener("click", () => {
        if (over) return; b.disabled = true;
        if (target.includes(ch)) { got.add(ch); b.classList.add("hit"); draw(false); if ([...target].every(x => got.has(x))) end(true); }
        else { b.classList.add("no"); lives.children[errors].classList.add("lost"); if (++errors >= LIVES) end(false); }
      });
      kbd.append(b);
    });
    draw(false);
    stage.replaceChildren(el("div", { class: "card" }, el("p", { class: "meta" }, "Término " + (i + 1) + " de " + words.length + " · Unidad " + w.unidad), el("p", { class: "q" }, w.pista), lives, blanks, kbd, live, next));
  };
  step();
}

/* ================= order the steps ================= */
function pickSequence(list){
  if (list.length === 1) return playSequence(list[0]);
  const { stage } = playView("Ordena los pasos", 0);
  stage.replaceChildren(el("p", { class: "sub" }, "Elija el procedimiento."), el("div", { class: "case-list" }, list.map(s =>
    el("button", { class: "game", type: "button", onclick: () => playSequence(s) }, el("span", { class: "gname" }, s.titulo), el("span", { class: "gdesc" }, "Unidad " + s.unidad), el("span", { class: "gcount" }, el("b", {}, String(s.pasos.length)), "pasos")))));
}
function playSequence(s){
  const { stage } = playView(s.titulo, 0);
  let placed = [], left = shuffle(s.pasos.map((p, i) => ({ ...p, i })));
  while (s.pasos.length > 1 && left.every((p, k) => p.i === k)) left = shuffle(left);
  const slots = el("ol", { class: "order-slots" }), poolBox = el("div", { class: "pool" }), live = el("div", { "aria-live": "polite" });
  const check = el("button", { class: "next", type: "button", disabled: true }, "Comprobar el orden");
  const poolLabel = el("p", { class: "label" }, "Pasos disponibles");
  const render = () => {
    slots.replaceChildren(...s.pasos.map((_, k) => { const p = placed[k]; const li = el("li", { class: p ? "filled" : "" }, p ? el("span", {}, p.t) : el("span", { style: "color:var(--muted)" }, "Toque un paso de abajo")); if (p) li.addEventListener("click", () => { placed.splice(k, 1); left.push(p); render(); }); return li; }));
    poolBox.replaceChildren(...left.map(p => el("button", { type: "button", onclick: () => { left = left.filter(x => x !== p); placed.push(p); render(); } }, p.t)));
    check.disabled = placed.length !== s.pasos.length; check.style.opacity = check.disabled ? .5 : 1;
  };
  check.addEventListener("click", () => {
    let ok = 0;
    [...slots.children].forEach((li, k) => { const p = placed[k], good = p.i === k; if (good) ok++; li.className = "filled " + (good ? "good" : "wrong"); li.replaceChildren(el("span", {}, p.t, el("small", {}, good ? p.f : "Va en el paso " + (p.i + 1) + " · " + p.f))); li.style.cursor = "default"; });
    if (ok === s.pasos.length) confetti();
    live.replaceChildren(ruling(ok === s.pasos.length, ok + " de " + s.pasos.length + " pasos en su lugar", s.nota, ok === s.pasos.length ? "¡Orden correcto!" : "Revise los pasos en rojo."));
    check.replaceWith(...doneBtns(() => playSequence(s), "Intentar de nuevo"));
    poolBox.remove(); poolLabel.remove();
  });
  render();
  stage.replaceChildren(el("div", { class: "card" }, el("p", { class: "meta" }, "Unidad " + s.unidad + " · Toque los pasos en orden; toque uno colocado para devolverlo."), slots, poolLabel, poolBox, live, check));
}


/* ================= 3D helpers ================= */
const coin = () => el("div", { class: "coin", "aria-hidden": "true" }, el("i", {}, el("b", {}, "§"), el("b", {}, "LB")));
function enableTilt(){
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll(".tile").forEach(t => {
    t.addEventListener("pointermove", e => {
      const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      t.style.setProperty("--ry", ((x - .5) * 14).toFixed(2) + "deg"); t.style.setProperty("--rx", ((.5 - y) * 12).toFixed(2) + "deg");
      t.style.setProperty("--mx", (x * 100).toFixed(0) + "%"); t.style.setProperty("--my", (y * 100).toFixed(0) + "%");
    });
    t.addEventListener("pointerleave", () => { t.style.setProperty("--rx", "0deg"); t.style.setProperty("--ry", "0deg"); });
  });
}
let heroSet = false;
function heroVideo(){
  const v = $("#hero-video"); if (!v || heroSet) return; heroSet = true;
  const V = (window.LBG_ASSETS && LBG_ASSETS.video) || {};
  const src = (innerWidth / innerHeight < 0.9 ? (V.v || V.h) : (V.h || V.v));
  if (!src || matchMedia("(prefers-reduced-motion: reduce)").matches) { v.remove(); return; }
  v.src = src; v.play && v.play().catch(() => {});
}
document.addEventListener("click", e => { if (e.target && e.target.id === "cta") $("#games-title").scrollIntoView({ behavior: "smooth", block: "start" }); });

$("#home-btn").addEventListener("click", () => { stopTimer(); renderHome(); });
renderHome();
