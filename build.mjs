// Собирает статический сайт в docs/ из content/*.mjs и src/. Запуск: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { build as bundle } from "esbuild";
import cfg from "./site.config.mjs";
import board from "./content/board.mjs";
import assist from "./content/assistant.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "docs");
const LANGS = ["ru", "en", "th"];
const PAGES = ["index", "signs", "letters", "led", "print", "dynamic", "robots", "branding", "metal", "repair"];
const MENU_ONLY = new Set(["metal", "repair"]); // в строку шапки не помещаются: есть в раскрывающемся меню, каталоге и подвале
const COLORS = { warm: "#ffd9a8", white: "#eaf2ff", orange: "#ff9a3d", blue: "#4d8dff", red: "#ff4d4d", green: "#46e08a" };

const content = {};
for (const l of LANGS) content[l] = (await import(pathToFileURL(path.join(ROOT, "content", `${l}.mjs`)).href)).default;

const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 8);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// {слово} в заголовке → акцентный цвет
const acc = (s) => esc(s).replace(/\{([^}]*)\}/g, "<em>$1</em>");
const plain = (s) => String(s).replace(/[{}]/g, "");

const svgCache = {};
function icon(name, cls = "") {
  if (!svgCache[name]) {
    const file = name === "line"
      ? "node_modules/simple-icons/icons/line.svg"
      : name.endsWith("-logo") // логотипы мессенджеров и соцсетей — залитые, как у LINE
        ? `node_modules/@phosphor-icons/core/assets/fill/${name}-fill.svg`
        : `node_modules/@phosphor-icons/core/assets/bold/${name}-bold.svg`;
    svgCache[name] = read(file).match(/<path[^>]*>|<title>.*?<\/title>/g).filter((t) => t.startsWith("<path")).join("");
  }
  const box = name === "line" ? "0 0 24 24" : "0 0 256 256";
  return `<svg class="ic ${cls}" viewBox="${box}" fill="currentColor" aria-hidden="true" focusable="false">${svgCache[name]}</svg>`;
}

const tel = `tel:+${cfg.phoneE164}`;
const waLink = (text) => `https://wa.me/${cfg.phoneE164}?text=${encodeURIComponent(text)}`;

// ---------- Общие блоки ----------

function stage(L, id, modes, labels, legend, withNotes, auto) {
  const def = "face";
  const s = L.stage;
  const chips = modes.map((m, i) =>
    `<label class="chip"><input type="radio" name="mode-${id}" value="${m}"${m === def ? " checked" : ""}><span>${esc(labels[m])}</span></label>`).join("");
  const sw = Object.entries(COLORS).map(([k, c], i) =>
    `<label class="swatch" title="${esc(s.colors[k])}"><input type="radio" name="color-${id}" value="${c}"${i === 0 ? " checked" : ""}><span style="--c:${c}"></span><span class="sr">${esc(s.colors[k])}</span></label>`).join("");
  return `
<div class="stagebox" data-stage${auto ? " data-auto" : ""}>
  <div class="stage" data-mode="${def}" data-time="night">
    <div class="scene">
      <div class="wall"></div>
      <div class="glowspill"></div>
      <div class="sign"><span class="sign-text">${esc(s.sample)}</span><canvas class="sign-led" aria-hidden="true"></canvas></div>
      <div class="shop" aria-hidden="true"><i></i><i class="door"></i><i></i></div>
      <div class="pave" aria-hidden="true"></div>
    </div>
    <div class="stage-time" role="group" aria-label="${esc(s.timeTitle)}">
      <button type="button" data-time="day" aria-pressed="false">${icon("sun")}<span>${esc(s.day)}</span></button>
      <button type="button" data-time="night" aria-pressed="true">${icon("moon")}<span>${esc(s.night)}</span></button>
    </div>
  </div>
  <div class="stage-ui">
    <label class="field"><span>${esc(s.label)}</span>
      <input type="text" maxlength="24" placeholder="${esc(s.placeholder)}" autocomplete="off" autocapitalize="characters" spellcheck="false" data-stage-input></label>
    <fieldset class="chips"><legend>${esc(legend)}</legend><div class="chips-row">${chips}</div></fieldset>
    <fieldset class="swatches"><legend>${esc(s.colorTitle)}</legend>${sw}</fieldset>
    ${withNotes ? `<p class="stage-note" data-stage-note aria-live="polite"></p>` : ""}
    <a class="btn btn-accent" data-stage-cta data-track="Contact" target="_blank" rel="noopener" href="${waLink(L.quiz.msgHead)}">${icon("whatsapp-logo")}<span>${esc(s.cta)}</span></a>
  </div>
</div>`;
}

// Картинки направлений — кинематографичные кадры
const photo = (name) => `<div class="vis vis-photo" aria-hidden="true"><img src="../assets/img/${name}.webp" alt="" width="1200" height="1200" loading="lazy" decoding="async"></div>`;
const VIS = { signs: photo("t-signs"), letters: photo("t-letters"), led: photo("t-led"), print: photo("t-print"), dynamic: photo("t-dynamic"), robots: photo("r-row"), branding: photo("t-branding"), metal: photo("t-metal"), repair: photo("t-repair") };
const ARROW = () => `<i class="btn-arrow">${icon("arrow-up-right")}</i>`;

function secHead(s, extra = "") {
  return `<header class="sec-head rv"><h2>${acc(s.h2)}</h2>${s.lead ? `<p class="lead">${esc(s.lead)}</p>` : ""}${extra}</header>`;
}

function rows(items, L, opts = {}) {
  const tag = opts.ordered ? "ol" : "ul";
  return `<${tag} class="rows${opts.ordered ? " rows-num" : ""}">` + items.map((it, i) => {
    const t = it.href
      ? `<a href="${it.href}">${esc(it.t)}${icon("arrow-up-right")}</a>`
      : esc(it.t);
    return `<li class="rv" style="--n:${i}">${opts.tag ? `<span class="tag">${esc(opts.tag)}</span>` : ""}<h3>${t}</h3><p>${esc(it.d)}</p></li>`;
  }).join("") + `</${tag}>`;
}

// ---------- Секции ----------

const R = {
  hero(s, L) {
    return `
<section class="hero cine night">
  <div class="shot" aria-hidden="true"><div class="cam"><img src="../assets/img/hero.webp" alt="" width="1600" height="1600" fetchpriority="high"><div class="plate"><canvas class="plate-art" aria-hidden="true"></canvas><span data-plate>${esc(L.stage.sample)}</span><em class="plate-slogan" data-slogan></em></div></div></div>
  <div class="grade" aria-hidden="true"></div>
  <div class="wrap cine-ui">
    <div class="cine-top">
      <h1>${acc(s.h1)}</h1>
      <p class="lead">${esc(s.lead)}</p>
    </div>
    <div class="cine-bottom">
      <label class="field"><span>${esc(L.stage.label)}</span>
        <input type="text" maxlength="18" placeholder="${esc(L.stage.placeholder)}" autocomplete="off" autocapitalize="characters" spellcheck="false" data-plate-input></label>
      <div class="cta-row">
        <a class="btn btn-accent btn-lg" href="#quote"><span>${esc(L.ui.quote)}</span>${ARROW()}</a>
        <a class="btn btn-ghost btn-lg" data-track="Contact" target="_blank" rel="noopener" href="${waLink(L.quiz.msgHead)}">${icon("whatsapp-logo")}<span>${esc(L.ui.wa)}</span></a>
      </div>
    </div>
  </div>
</section>`;
  },

  // Конструктор вывески — первая вкладка на главной; тексты берёт из блока первого экрана
  trial(s, L) {
    return `
<section class="sec night demo-light stage-sec" id="${s.id}">
  <div class="wrap">
    <header class="sec-head rv"><h2>${esc(s.try)}</h2><ul class="facts">${s.facts.map((f) => `<li>${icon("check")}<span>${esc(f)}</span></li>`).join("")}</ul></header>
    ${stage(L, "hero", ["face", "halo", "neon", "box", "led"], L.stage.modes, L.stage.modesTitle, false, true)}
  </div>
</section>`;
  },

  marquee(s) {
    const run = s.items.map((i) => `<span>${esc(i)}</span>`).join("");
    return `<div class="marquee" aria-hidden="true"><div class="marquee-track">${run}${run}</div></div>`;
  },

  head(s, L, key) {
    const copy = `
      <nav class="crumbs" aria-label="${esc(L.ui.home)}"><a href="index.html">${esc(L.ui.home)}</a><span aria-hidden="true">/</span><span aria-current="page">${esc(L.ui.nav[key])}</span></nav>
      <h1>${acc(s.h1)}</h1>
      <p class="lead">${esc(s.lead)}</p>`;
    const cta = `
      <div class="cta-row">
        <a class="btn btn-accent btn-lg" href="#quote"><span>${esc(L.ui.quote)}</span>${ARROW()}</a>
        <a class="btn btn-ghost btn-lg" data-track="Contact" target="_blank" rel="noopener" href="${waLink(L.quiz.msgHead)}">${icon("whatsapp-logo")}<span>${esc(L.ui.wa)}</span></a>
      </div>`;
    // «Вывески»: ночная улица, название клиента появляется на вывеске в кадре
    if (key === "signs") return `
<section class="phead phead-shot night">
  <div class="shot" aria-hidden="true"><div class="cam"><img src="../assets/img/street.webp" alt="" width="1600" height="1600" fetchpriority="high"><div class="plate"><span data-plate>${esc(L.stage.sample)}</span></div></div></div>
  <div class="wrap phead-grid">
    <div class="phead-copy">${copy}
      <div class="plate-gap" data-plate-gap aria-hidden="true"></div>
      <label class="field phead-field"><span>${esc(L.stage.label)}</span>
        <input type="text" maxlength="18" placeholder="${esc(L.stage.placeholder)}" autocomplete="off" autocapitalize="characters" spellcheck="false" data-plate-input></label>${cta}
    </div>
  </div>
</section>`;
    // «Объёмные буквы»: крупный план светящейся буквы, цвет свечения выбирается кружками
    if (key === "letters") {
      const sw = Object.entries(COLORS).map(([k, c], i) =>
        `<label class="swatch" title="${esc(L.stage.colors[k])}"><input type="radio" name="tint" value="${c}"${i === 0 ? " checked data-off" : ""}><span style="--c:${c}"></span><span class="sr">${esc(L.stage.colors[k])}</span></label>`).join("");
      return `
<section class="phead phead-tint night" data-tint>
  <img class="phead-bg" src="../assets/img/h-letters.webp" alt="" width="1600" height="1600" fetchpriority="high" aria-hidden="true">
  <div class="tint" aria-hidden="true"></div>
  <div class="wrap phead-grid">
    <div class="phead-copy">${copy}
      <fieldset class="swatches phead-swatches"><legend>${esc(L.stage.colorTitle)}</legend>${sw}</fieldset>${cta}
    </div>
  </div>
</section>`;
    }
    return `
<section class="phead night">
  <img class="phead-bg" src="../assets/img/${s.k === "robots" ? "r-row" : "t-" + s.k}.webp" alt="" width="1200" height="1200" fetchpriority="high" aria-hidden="true">
  <div class="wrap phead-grid">
    <div class="phead-copy">${copy}${cta}
    </div>
  </div>
</section>`;
  },

  tiles(s, L) {
    return `
<section class="sec night" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    <div class="bento">${s.items.map((it, i) => `
      <a class="tile tile-${it.k} rv" style="--i:${i}" href="${it.k}.html">
        ${VIS[it.k]}
        <span class="tile-go">${icon("arrow-up-right")}</span>
        <span class="tile-txt"><strong>${esc(it.title)}</strong><span>${esc(it.text)}</span></span>
      </a>`).join("")}
    </div>
  </div>
</section>`;
  },

  place(s, L) {
    const tabs = s.tabs.map((t, i) =>
      `<button type="button" role="tab" id="t-${t.k}" aria-controls="p-${t.k}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-k="${t.k}">${esc(t.title)}</button>`).join("");
    const panels = s.tabs.map((t, i) => `
      <div role="tabpanel" id="p-${t.k}" aria-labelledby="t-${t.k}"${i === 0 ? "" : " hidden"}>
        <p>${esc(t.text)}</p>
        <ul class="ticks">${t.points.map((p) => `<li>${icon("check")}<span>${esc(p)}</span></li>`).join("")}</ul>
        ${t.exec ? `<p class="exec-title">${esc(L.ui.execLabel)}</p><ul class="exec">${t.exec.map((e) => `<li><a href="${e.href}">${esc(e.label)}</a></li>`).join("")}</ul>` : ""}
      </div>`).join("");
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    <div class="place rv" data-place>
      <div class="place-art" data-k="${s.tabs[0].k}"><img class="pp pp-facade" src="../assets/img/t-signs.webp" alt="" width="1200" height="1200" loading="lazy"><img class="pp pp-roof" src="../assets/img/hero.webp" alt="" width="1600" height="1600" loading="lazy"><img class="pp pp-inside" src="../assets/img/p-inside.webp" alt="" width="1200" height="1200" loading="lazy"></div>
      <div class="place-side">
        <div class="place-tabs" role="tablist" aria-label="${esc(plain(s.h2))}">${tabs}</div>
        ${panels}
        ${s.cta ? `<a class="btn btn-ink" href="${s.cta.href}"><span>${esc(s.cta.label)}</span>${icon("arrow-right")}</a>` : ""}
      </div>
    </div>
  </div>
</section>`;
  },

  list(s, L) {
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap split">
    ${secHead(s)}
    ${rows(s.items, L)}
  </div>
</section>`;
  },

  steps(s, L) {
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap split">
    ${secHead(s)}
    ${rows(s.items, L, { ordered: true })}
  </div>
</section>`;
  },

  duo(s, L) {
    const col = (c) => `<div class="duo-col"><h2 class="rv">${acc(c.h2)}</h2>${rows(c.items, L, { tag: c.tag })}</div>`;
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap duo">${col(s.a)}${col(s.b)}</div>
</section>`;
  },

  feature(s, L) {
    const img = s.img
      ? `<figure class="feature-img rv"><img src="../assets/img/${s.img}.webp" alt="${esc(plain(s.h2))}" width="900" height="1600" loading="lazy" decoding="async"></figure>`
      : "";
    return `
<section class="sec ${s.tone} feature${s.img ? "" : " feature-solo"}" id="${s.id}">
  <div class="wrap feature-grid">
    <div class="feature-copy rv">
      <h2>${acc(s.h2)}</h2>
      ${s.text.map((p) => `<p class="lead">${esc(p)}</p>`).join("")}
      ${s.points.length ? `<ul class="ticks">${s.points.map((p) => `<li>${icon("check")}<span>${esc(p)}</span></li>`).join("")}</ul>` : ""}
      <a class="btn btn-accent btn-lg" href="${s.cta.href}"><span>${esc(s.cta.label)}</span>${icon("arrow-right")}</a>
    </div>
    ${img}
  </div>
</section>`;
  },

  table(s, L) {
    const cell = (c) => c === "+"
      ? `<span class="yes">${icon("check")}<span class="sr">${esc(L.ui.yes)}</span></span>`
      : c === "-" ? `<span class="no" aria-hidden="true">—</span><span class="sr">${esc(L.ui.no)}</span>` : esc(c);
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    <div class="tablewrap rv" tabindex="0" role="region" aria-label="${esc(plain(s.h2))}">
      <table>
        <thead><tr>${s.cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${s.rows.map((r) => `<tr>${r.map((c, i) => i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
    <p class="note table-hint">${esc(L.ui.tableHint)}</p>
    ${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}
  </div>
</section>`;
  },

  tiers(s, L, key) {
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    <div class="tiers">${s.items.map((t, i) => `
      <article class="tier tier-${i + 1} rv" style="--i:${i}">
        <h3>${esc(t.name)}</h3>
        <p class="tier-for">${esc(t.for)}</p>
        <ul class="ticks">${t.specs.map((p) => `<li>${icon("check")}<span>${esc(p)}</span></li>`).join("")}</ul>
        <p class="tier-price">${esc(t.price || L.ui.priceOnRequest)}</p>
        <a class="btn ${i === 2 ? "btn-accent" : "btn-line"}" href="#quote" data-note="${esc(t.name)}">${esc(L.ui.quote)}</a>
      </article>`).join("")}
    </div>
  </div>
</section>`;
  },

  demo(s, L) {
    if (s.k === "lighting") {
      return `
<section class="sec ${s.tone} demo-light" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    ${stage(L, "light", ["none", "face", "side", "halo", "pixel", "rgb"], L.stage.lightModes, L.stage.lightTitle, true)}
  </div>
</section>`;
    }
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    <div class="pitch rv" data-pitch>
      <div class="pitch-screen" aria-hidden="true"><canvas></canvas></div>
      <div class="pitch-ui">
        <label for="pitch-r">${esc(s.sliderLabel)} <output for="pitch-r" data-out>P4</output></label>
        <input id="pitch-r" type="range" min="1" max="10" step="0.5" value="4">
        <div class="pitch-scale" aria-hidden="true"><span>P1</span><span>P10</span></div>
        <p class="pitch-dist">${esc(s.distLabel)} <strong data-dist>4 ${esc(s.unit)}</strong></p>
        <div class="pitch-range" aria-live="polite"><h3 data-rt></h3><p data-rd></p></div>
        <p class="note">${esc(s.note)}</p>
      </div>
    </div>
  </div>
</section>`;
  },

  model(s) {
    return `
<section class="sec ${s.tone} model" id="${s.id}">
  <div class="wrap model-grid">
    <div class="model-view rv" data-model>
      <div class="vis vis-letters" aria-hidden="true"><span>B</span></div>
      <p class="model-hint" aria-hidden="true">${icon("hand-grabbing")}<span>${esc(s.hint)}</span></p>
    </div>
    ${secHead(s)}
    <div class="model-side">
      <div class="parts rv">${s.parts.map((p) => `<button type="button" class="part" data-part="${p.k}" aria-pressed="false"><strong>${esc(p.t)}</strong><span>${esc(p.d)}</span></button>`).join("")}</div>
      <button type="button" class="btn btn-ghost" data-explode data-on="${esc(s.assemble)}" data-off="${esc(s.explode)}">${esc(s.explode)}</button>
    </div>
  </div>
</section>`;
  },

  gallery(s) {
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap">
    ${secHead(s)}
    <div class="shots rv" tabindex="0" role="region" aria-label="${esc(plain(s.h2))}">${s.items.map((it) => `<figure><img src="../assets/img/${it.img}.webp" alt="${esc(it.alt)}" width="640" height="1138" loading="lazy" decoding="async"></figure>`).join("")}</div>
  </div>
</section>`;
  },

  faq(s) {
    return `
<section class="sec ${s.tone}" id="${s.id}">
  <div class="wrap split">
    ${secHead(s)}
    <div class="faq">${s.items.map((q) => `
      <details class="rv"><summary><span>${esc(q.q)}</span>${icon("caret-down")}</summary><p>${esc(q.a)}</p></details>`).join("")}
    </div>
  </div>
</section>`;
  }
};

function quote(L, key) {
  const q = L.quiz;
  const prod = Object.entries(q.products).map(([k, v]) =>
    `<label class="chip"><input type="checkbox" name="what" value="${esc(v)}"${k === key ? " checked" : ""}><span>${esc(v)}</span></label>`).join("");
  const place = Object.entries(q.places).map(([k, v]) =>
    `<label class="chip"><input type="radio" name="where" value="${esc(v)}"><span>${esc(v)}</span></label>`).join("");
  return `
<section class="sec night quote" id="quote">
  <img class="quote-bg" src="../assets/img/street.webp" alt="" width="1600" height="1600" loading="lazy" aria-hidden="true">
  <div class="wrap quote-grid">
    <div class="quote-copy rv">
      <h2>${acc(q.h2)}</h2>
      <p class="lead">${esc(q.lead)}</p>
      <a class="bigphone" data-track="Contact" href="${tel}">${icon("phone")}<span>${esc(cfg.phoneDisplay)}</span></a>
    </div>
    <form class="quiz rv" data-quiz novalidate>
      <fieldset class="chips chips-many"><legend>${esc(q.q1)}</legend><div class="chips-row">${prod}</div></fieldset>
      <fieldset class="chips"><legend>${esc(q.q2)}</legend><div class="chips-row">${place}</div></fieldset>
      <label class="field"><span>${esc(q.q3)}</span>
        <textarea name="note" rows="3" maxlength="600" aria-describedby="q3hint"></textarea>
        <small id="q3hint">${esc(q.q3hint)}</small></label>
      <div class="quiz-send">
        <button type="submit" class="btn btn-accent btn-lg" data-send="wa">${icon("whatsapp-logo")}<span>${esc(q.sendWa)}</span></button>
        <button type="button" class="btn btn-ghost" data-send="tg">${icon("telegram-logo")}<span>${esc(q.sendTg)}</span></button>
        <button type="button" class="btn btn-ghost" data-send="line">${icon("line")}<span>${esc(q.sendLine)}</span></button>
      </div>
      <p class="note">${esc(q.note)}</p>
    </form>
  </div>
</section>`;
}

function contacts(L) {
  const c = L.contacts;
  const social = [["instagram", "instagram-logo", "Instagram"], ["facebook", "facebook-logo", "Facebook"], ["tiktok", "tiktok-logo", "TikTok"], ["youtube", "youtube-logo", "YouTube"]]
    .filter(([k]) => cfg[k])
    .map(([k, ic, name]) => `<li><a href="${cfg[k]}" target="_blank" rel="noopener">${icon(ic)}<span>${name}</span></a></li>`).join("");
  const lineBtn = cfg.line
    ? `<a href="${cfg.line}" data-track="Contact" target="_blank" rel="noopener">${icon("line")}<span>${esc(c.line)}</span></a>`
    : `<button type="button" data-send="line">${icon("line")}<span>${esc(c.line)}</span></button>`;
  return `
<section class="sec paper contacts" id="contacts">
  <div class="wrap contacts-grid">
    <div class="contacts-copy rv">
      <h2>${acc(c.h2)}</h2>
      <p class="lead">${esc(c.lead)}</p>
      <ul class="channels">
        <li><a href="${tel}" data-track="Contact">${icon("phone")}<span>${esc(c.call)}</span></a></li>
        <li><a href="${waLink(L.quiz.msgHead)}" data-track="Contact" target="_blank" rel="noopener">${icon("whatsapp-logo")}<span>${esc(c.wa)}</span></a></li>
        <li>${lineBtn}</li>
        <li><a href="${cfg.telegram}" data-track="Contact" target="_blank" rel="noopener">${icon("telegram-logo")}<span>${esc(c.tg)}</span></a></li>
      </ul>
      <div class="follow"><h3>${esc(c.followTitle)}</h3><ul class="social">${social}</ul></div>
    </div>
    <div class="map rv">
      <p class="map-line">${icon("map-pin")}<span>${esc(c.place)}</span>${cfg.mapLink ? `<a href="${cfg.mapLink}" target="_blank" rel="noopener">${esc(c.mapOpen)}</a>` : ""}<button type="button" class="map-toggle" data-map-toggle aria-expanded="false" aria-controls="map-box">${esc(L.ui.mapShow)}</button></p>
      <div class="map-box" id="map-box"><iframe title="${esc(c.mapTitle)}" src="${cfg.mapEmbed}" loading="lazy" referrerpolicy="no-referrer"></iframe></div>
    </div>
  </div>
</section>`;
}

// Разделы страницы — вкладками: виден один, остальные открываются по нажатию, поэтому страница короткая.
// Блоки первого экрана, ленты и каталога остаются на странице как есть.
const TOP = new Set(["hero", "head", "marquee", "tiles"]);
const panelsOf = (p) => p.sections.flatMap((s) =>
  s.type === "hero" ? [{ ...s, type: "trial", id: "try" }] : TOP.has(s.type) ? [] : [s]);

function deck(panels, L, key) {
  const tabs = panels.map((s, i) =>
    `<a class="deck-tab" role="tab" id="tab-${s.id}" href="#${s.id}" aria-controls="${s.id}" aria-selected="${i === 0}"${i === 0 ? "" : ` tabindex="-1"`}>${esc(s.tab)}</a>`).join("");
  const body = panels.map((s, i) => {
    const next = panels[i + 1];
    const go = next
      ? `<a class="btn btn-line" href="#${next.id}"><span>${esc(L.ui.next)}: ${esc(next.tab)}</span>${icon("arrow-right")}</a>`
      : `<a class="btn btn-accent" href="#quote"><span>${esc(L.ui.quote)}</span>${icon("arrow-right")}</a>`;
    return R[s.type](s, L, key)
      .replace(`<section class="`, `<section data-panel role="tabpanel" aria-labelledby="tab-${s.id}" class="${i === 0 ? "is-on " : ""}`)
      .replace(/<\/section>\s*$/, `  <div class="wrap deck-next">${go}</div>\n</section>`);
  }).join("\n");
  return `
<div class="deck" data-deck>
  <div class="deck-bar"><div class="wrap"><div class="deck-tabs" role="tablist" aria-label="${esc(L.ui.sections)}">${tabs}</div></div></div>
${body}
</div>`;
}

// ---------- Каркас страницы ----------

// Счётчики посещений: номера в site.config.mjs; только на своём домене, чтобы просмотры на компьютере не портили статистику
function counters() {
  const ga = cfg.ga4Id ? `var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${cfg.ga4Id}";document.head.append(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag("js",new Date());gtag("config","${cfg.ga4Id}");` : "";
  const cl = cfg.clarityId ? `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script","${cfg.clarityId}");` : "";
  return ga || cl ? `<script>if(location.hostname.endsWith("${cfg.domain}")){${ga}${cl}}</script>` : "";
}

// Карточка компании для Google: только то, что уже написано на сайте
function business(L) {
  const data = {
    "@context": "https://schema.org", "@type": "LocalBusiness", "@id": `${cfg.baseUrl}#bst`, name: "BST Phuket",
    url: `${cfg.baseUrl}${L.lang}/index.html`, telephone: `+${cfg.phoneE164}`, image: `${cfg.baseUrl}assets/img/og.png`, logo: `${cfg.baseUrl}assets/img/logo.png`,
    description: L.pages.index.description, address: { "@type": "PostalAddress", addressLocality: "Chalong", addressRegion: "Phuket", addressCountry: "TH" },
    areaServed: "Phuket", sameAs: [cfg.instagram, cfg.facebook, cfg.youtube, cfg.tiktok].filter(Boolean),
    makesOffer: PAGES.slice(1).map((k) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: L.ui.nav[k], url: `${cfg.baseUrl}${L.lang}/${k}.html` } }))
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

function page(L, key, ver) {
  const p = L.pages[key];
  const file = `${key}.html`;
  const nav = (cls, all) => PAGES.slice(1).filter((k) => all || !MENU_ONLY.has(k)).map((k) =>
    `<a${cls ? ` class="${cls}"` : ""} href="${k}.html"${k === key ? ` aria-current="page"` : ""}>${esc(L.ui.nav[k])}</a>`).join("");
  // Раскрывающееся меню показывает всё дерево из документа заказчика: раздел и его подпункты
  const subs = (k) => L.pages[k].sections.flatMap((x) => x.type === "duo"
    ? [[x.id, x.a.h2], [x.id, x.b.h2]]
    : x.id && x.h2 ? [[x.id, x.h2]] : []).map(([id, h]) => `<a href="${k}.html#${id}">${esc(plain(h))}</a>`).join("");
  const tree = PAGES.map((k) => `<div class="menu-group"><a class="menu-top" href="${k}.html"${k === key ? ` aria-current="page"` : ""}>${esc(k === "index" ? L.ui.home : L.ui.nav[k])}</a><div class="menu-subs">${subs(k)}</div></div>`).join("");
  const langs = LANGS.map((l) =>
    `<a href="../${l}/${file}" lang="${content[l].htmlLang}" hreflang="${content[l].htmlLang}" data-lang="${l}"${l === L.lang ? ` aria-current="true"` : ""} title="${esc(content[l].name)}">${content[l].short}</a>`).join("");
  const alt = LANGS.map((l) => `<link rel="alternate" hreflang="${content[l].htmlLang}" href="${cfg.baseUrl}${l}/${file}">`).join("\n");
  const fonts = L.lang === "th"
    ? "family=Montserrat:wght@500;600;700;800;900&family=Prompt:wght@400;500;600;700;800"
    : "family=Montserrat:wght@500;600;700;800;900";
  const js = {
    lang: L.lang, v3d: ver.v3d, assistUrl: cfg.assistUrl || "",
    wa: cfg.phoneE164, tg: cfg.telegram, line: cfg.line, phone: cfg.phoneLocal, pixel: cfg.metaPixelId,
    t: {
      sample: L.stage.sample, modes: { ...L.stage.modes, ...L.stage.lightModes }, notes: L.stage.notes, msg: L.stage.msg,
      msgHead: L.quiz.msgHead, msgWhat: L.quiz.msgWhat, msgWhere: L.quiz.msgWhere, msgNote: L.quiz.msgNote,
      copied: L.quiz.copied, lineHint: L.quiz.lineHint
    }
  };
  if (key === "index") js.vBoard = ver.board;
  const pitch = p.sections.find((s) => s.type === "demo" && s.k === "pitch");
  if (pitch) js.t.pitch = { unit: pitch.unit, ranges: pitch.ranges };

  return `<!doctype html>
<html lang="${L.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${cfg.noindex ? `<meta name="robots" content="noindex">` : ""}
<link rel="canonical" href="${cfg.baseUrl}${L.lang}/${file}">
${alt}
<link rel="alternate" hreflang="x-default" href="${cfg.baseUrl}en/${file}">
${counters()}
${key === "index" ? business(L) : ""}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${cfg.baseUrl}${L.lang}/${file}">
<meta property="og:image" content="${cfg.baseUrl}assets/img/og.png">
<meta name="theme-color" content="#050B1F">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">
<script>document.documentElement.className="js"</script>
<link rel="stylesheet" href="../assets/site.css?v=${ver.css}">
<link rel="stylesheet" href="../assets/assistant.css?v=${ver.as}">
</head>
<body data-page="${key}">
<a class="skip" href="#main">${esc(L.ui.skip)}</a>
<header class="hdr" data-hdr>
  <div class="wrap hdr-in">
    <a class="logo" href="index.html" aria-label="BST Phuket — ${esc(L.ui.home)}"><img src="../assets/img/logo.png" alt="BST" width="404" height="147"><span>Phuket</span></a>
    <nav class="nav" aria-label="${esc(L.ui.menu)}">${nav("")}</nav>
    <div class="hdr-tools">
      <div class="langs" role="group" aria-label="${esc(L.ui.langLabel)}">${langs}</div>
      <a class="btn btn-accent btn-sm hdr-cta" href="#quote">${esc(L.ui.quoteShort)}</a>
      <button type="button" class="burger" aria-expanded="false" aria-controls="menu" data-burger><span class="sr" data-open="${esc(L.ui.menu)}" data-close="${esc(L.ui.close)}">${esc(L.ui.menu)}</span>${icon("list", "i-open")}${icon("x", "i-close")}</button>
    </div>
  </div>
  <div class="menu" id="menu" hidden>
    <nav class="wrap menu-in" aria-label="${esc(L.ui.menu)}">
      ${tree}
      <a class="menu-phone" href="${tel}">${icon("phone")}<span>${esc(cfg.phoneDisplay)}</span></a>
    </nav>
  </div>
</header>
<div class="hdr-sentinel" aria-hidden="true"></div>
<main id="main">
${p.sections.filter((s) => TOP.has(s.type)).map((s) => R[s.type](s, L, key)).join("\n")}
${deck(panelsOf(p), L, key)}
${key === "index" ? `<section class="sec night manifesto"><div class="wrap"><p data-scrub>${esc(L.footer.about)}</p></div></section>` : ""}
${quote(L, key)}
${contacts(L)}
</main>
<footer class="ftr night">
  <div class="wrap ftr-grid">
    <div>
      <a class="logo" href="index.html" aria-label="BST Phuket — ${esc(L.ui.home)}"><img src="../assets/img/logo.png" alt="BST" width="404" height="147"><span>Phuket</span></a>
      <p>${esc(L.footer.about)}</p>
    </div>
    <nav aria-label="${esc(L.footer.navTitle)}">
      <h2>${esc(L.footer.navTitle)}</h2>
      ${nav("", true)}
    </nav>
    <div class="ftr-contact">
      <a href="${tel}">${esc(cfg.phoneDisplay)}</a>
      <div class="langs" role="group" aria-label="${esc(L.ui.langLabel)}">${langs}</div>
    </div>
  </div>
  <div class="wrap ftr-base"><span>© ${new Date().getFullYear()} BST Phuket. ${esc(L.footer.rights)}</span>${cfg.ga4Id || cfg.clarityId ? ` <span>${esc(L.footer.stats)}</span>` : ""}</div>
</footer>
<div class="dock" data-dock>
  <a class="btn btn-ghost" data-track="Contact" target="_blank" rel="noopener" href="${waLink(L.quiz.msgHead)}">${icon("whatsapp-logo")}<span>WhatsApp</span></a>
  <a class="btn btn-accent" href="#quote">${esc(L.ui.quote)}</a>
</div>
<div class="toast" role="status" aria-live="polite" data-toast></div>
<script>window.BST=${JSON.stringify(js).replace(/</g, "\\u003c")}</script>
<script src="../assets/site.js?v=${ver.js}" defer></script>
<script src="../assets/fx.js?v=${ver.fx}" defer></script>
<script>window.BST_ASSIST=${JSON.stringify(assist[L.lang]).replace(/</g, "\\u003c")}</script>
<script src="../assets/assistant.js?v=${ver.as}" defer></script>
</body>
</html>
`;
}

// Корень сайта: отправляет на язык браузера и сохраняет метки рекламы из адреса
function gateway(ver) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(content.en.pages.index.title)}</title>
<meta name="description" content="${esc(content.en.pages.index.description)}">
${cfg.noindex ? `<meta name="robots" content="noindex">` : ""}
<meta property="og:title" content="BST Phuket">
<meta property="og:description" content="${esc(content.en.pages.index.description)}">
<meta property="og:image" content="${cfg.baseUrl}assets/img/og.png">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<script>(function(){var l="en";try{var s=localStorage.getItem("bst-lang"),n=(navigator.language||"en").slice(0,2).toLowerCase();l=s||(n==="ru"?"ru":n==="th"?"th":"en")}catch(e){}location.replace(l+"/"+location.search+location.hash)})()</script>
<noscript><meta http-equiv="refresh" content="0;url=en/"></noscript>
<link rel="stylesheet" href="assets/site.css?v=${ver.css}">
</head>
<body class="gate night">
<main class="gate-in">
  <p class="logo"><img src="assets/img/logo.png" alt="BST" width="404" height="147"><span>Phuket</span></p>
  <nav aria-label="Language">${LANGS.map((l) => `<a class="btn btn-ghost btn-lg" href="${l}/" lang="${content[l].htmlLang}">${esc(content[l].name)}</a>`).join("")}</nav>
</main>
</body>
</html>
`;
}

// ---------- Сборка ----------

rmSync(OUT, { recursive: true, force: true });
mkdirSync(path.join(OUT, "assets"), { recursive: true });
const css = read("src/site.css");
const jsSrc = read("src/site.js");
const fxSrc = read("src/fx.js");
const ver = { css: hash(css), js: hash(jsSrc), fx: hash(fxSrc) };
writeFileSync(path.join(OUT, "assets/fx.js"), fxSrc);
// «Умный билборд»: слова и примеры рекламы — отдельным файлом на каждый язык; страница подгружает его, когда человек начал печатать название
ver.board = hash(JSON.stringify(board));
for (const l of LANGS) {
  const kinds = Object.fromEntries(Object.entries(board.kinds).map(([k, v]) => [k, { s: v.strong, w: v.weak, t: v.slogan[l] }]));
  writeFileSync(path.join(OUT, `assets/board.${l}.json`), JSON.stringify({ kinds }));
}
// Помощник-бот: отдельные файлы, подключаются на каждой странице
const asJs = read("src/assistant.js"), asCss = read("src/assistant.css");
ver.as = hash(asJs + asCss);
writeFileSync(path.join(OUT, "assets/assistant.js"), asJs);
writeFileSync(path.join(OUT, "assets/assistant.css"), asCss);
// 3D-модель: three.js и сцена собираются в один файл, который страница подгружает по требованию
await bundle({ entryPoints: [path.join(ROOT, "src/scene3d.js")], bundle: true, minify: true, format: "esm", target: "es2020", outfile: path.join(OUT, "assets/scene3d.js"), logLevel: "error" });
ver.v3d = hash(readFileSync(path.join(OUT, "assets/scene3d.js")));
writeFileSync(path.join(OUT, "assets/site.css"), css);
writeFileSync(path.join(OUT, "assets/site.js"), jsSrc);
cpSync(path.join(ROOT, "src/img"), path.join(OUT, "assets/img"), { recursive: true });
cpSync(path.join(ROOT, "src/look"), path.join(OUT, "look"), { recursive: true }); // страница с тремя вариантами первого экрана
if (existsSync(path.join(ROOT, "src/favicon.svg"))) cpSync(path.join(ROOT, "src/favicon.svg"), path.join(OUT, "assets/favicon.svg"));
writeFileSync(path.join(OUT, ".nojekyll"), "");
// Свой домен: GitHub Pages берёт его из файла CNAME; без этого файла после пересборки сайт вернулся бы на a1exxx.github.io
if (cfg.domain) writeFileSync(path.join(OUT, "CNAME"), `${cfg.domain}\n`);
// Для поисковиков, когда сайт открыт для поиска: карта сайта и robots.txt (страница /look/ закрыта своим тегом noindex)
if (!cfg.noindex) {
  const urls = LANGS.flatMap((l) => PAGES.map((k) => `${cfg.baseUrl}${l}/${k}.html`));
  writeFileSync(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
  writeFileSync(path.join(OUT, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${cfg.baseUrl}sitemap.xml\n`);
}
if (cfg.googleVerify) writeFileSync(path.join(OUT, cfg.googleVerify), `google-site-verification: ${cfg.googleVerify}`); // подтверждение для Search Console, не удалять
writeFileSync(path.join(OUT, "index.html"), gateway(ver));

let n = 0;
for (const l of LANGS) {
  mkdirSync(path.join(OUT, l), { recursive: true });
  for (const key of PAGES) {
    writeFileSync(path.join(OUT, l, `${key}.html`), page(content[l], key, ver));
    n++;
  }
}
console.log(`Собрано страниц: ${n} (+ корневая) → docs/`);
