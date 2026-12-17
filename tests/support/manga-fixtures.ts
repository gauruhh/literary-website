/*
 * FABRICATED placeholder manga for the importer tests (Phase 3 M5 checkpoint 3). Written for
 * the tests and clearly labelled; no real literature (CLAUDE.md rule 1). Several structures,
 * as the plan's requirement 1 asks: data-page sections, page containers without markers, bare
 * SVG pages, a standalone SVG, varied viewBoxes and aspect ratios, HTML-positioned and
 * SVG-text bubbles, light and dark rules, Nepali and English text, and hostile content.
 */

const SVG = 'xmlns="http://www.w3.org/2000/svg"';

/** Panel art with a gradient whose id repeats on every page (ids must be prefixed per page). */
function panelArt(n: number, w = 800, h = 1200) {
  return `<svg ${SVG} viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="art">
  <defs><linearGradient id="sky"><stop offset="0" stop-color="#cfe8ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>
  <rect x="20" y="20" width="${w - 40}" height="${h / 2 - 30}" fill="none" stroke="#111" stroke-width="6"/>
  <path d="M40 ${h - 80} L${w / 2} ${h / 2 + 40} L${w - 40} ${h - 80} Z" fill="#334" stroke="#000" stroke-width="2"/>
  <circle cx="${w / 3}" cy="${h / 4}" r="${40 + n * 10}" fill="#f4c542" stroke="#111" stroke-width="3"/>
  <ellipse cx="${(w * 2) / 3}" cy="${h / 4}" rx="90" ry="50" fill="#fff" stroke="#111" stroke-width="3"/>
  <text x="${(w * 2) / 3}" y="${h / 4 + 8}" text-anchor="middle" font-family="Bangers, cursive" font-size="28">PLACEHOLDER ${n}</text>
</svg>`;
}

/** A: pages marked with data-page, the comic's own script and controls, CSS tricks. */
export function dataPageManga(pages = 3): string {
  const sections = Array.from(
    { length: pages },
    (
      _,
      i,
    ) => `<section class="page${i === 0 ? " active" : ""}" data-page="${i + 1}" id="page-${i + 1}">
  ${panelArt(i + 1)}
  <div class="bubble" style="position:absolute; left:12%; top:62%; width:40%">Placeholder speech, page ${i + 1}.</div>
  <p class="caption" lang="ne">नमुना  कथन, पृष्ठ ${i + 1} (placeholder)</p>
</section>`,
  ).join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Placeholder manga A</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bangers&family=Patrick+Hand&display=swap" rel="stylesheet">
<style>
  @import url("https://example.org/extra.css");
  @font-face { font-family: "Placeholder Hand"; src: url("https://example.org/hand.woff2"); }
  @keyframes wobble { from { transform: rotate(0) } to { transform: rotate(2deg) } }
  body { margin: 0; background: #faf7f0; color: #111; font-family: "Patrick Hand", cursive; }
  .page { display: none; position: relative; max-width: 800px; margin: 0 auto; }
  .page.active { display: block; }
  .bubble { background: #fff; border: 3px solid #111; border-radius: 24px; padding: 8px 12px; font-family: "Patrick Hand", cursive; animation: wobble 2s infinite; z-index: 99999; }
  .caption { font-family: "Comic Sans MS", "Patrick Hand", cursive; white-space: pre-wrap; }
  #page-1 .caption { font-weight: bold; }
  nav { position: fixed; bottom: 0; }
  @media (prefers-color-scheme: dark) { body { background: #111; color: #eee; } .bubble { background: #222; color: #eee; } }
</style></head>
<body>
<nav><button onclick="go(-1)">Prev</button><button onclick="go(1)">Next</button></nav>
${sections}
<script>
  let current = 0; const pages = document.querySelectorAll(".page");
  function go(step) { pages[current].classList.remove("active"); current = Math.max(0, Math.min(pages.length - 1, current + step)); pages[current].classList.add("active"); }
  document.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); });
</script>
</body></html>`;
}

/** B: page containers (no markers), each with one drawing and HTML bubbles. */
export function containerManga(): string {
  const page = (n: number) => `<div class="sheet">
  ${panelArt(n, 600, 900)}
  <div class="bubble b${n}">Placeholder container bubble ${n}</div>
</div>`;
  return `<!doctype html><html><head><style>
  .sheet { position: relative; width: 600px; margin: 20px auto; }
  .bubble { position: absolute; top: 10px; right: 10px; background: #fff; border: 2px solid #000; padding: 4px; font-family: Bangers, cursive; }
</style></head><body><main>${page(1)}${page(2)}</main></body></html>`;
}

/** C: bare SVG pages with SVG-text bubbles, different sizes, Nepali text. */
export function bareSvgManga(): string {
  return `<!doctype html><html><body style="margin:0;background:#fff">
<svg ${SVG} viewBox="0 0 1000 700" width="1000" height="700">
  <rect width="1000" height="700" fill="#fdf6e3"/>
  <rect x="30" y="30" width="940" height="640" fill="none" stroke="#222" stroke-width="8"/>
  <ellipse cx="500" cy="200" rx="260" ry="90" fill="#fff" stroke="#000" stroke-width="4"/>
  <text x="500" y="212" text-anchor="middle" font-family="sans-serif" font-size="34">नमुना संवाद (placeholder)</text>
  <polygon points="100,650 300,420 500,650" fill="#556"/>
</svg>
<svg ${SVG} viewBox="0 0 600 900" width="600" height="900">
  <rect width="600" height="900" fill="#eef"/>
  <line x1="0" y1="450" x2="600" y2="450" stroke="#000" stroke-width="5"/>
  <text x="300" y="300" text-anchor="middle" font-family="serif" font-size="40">Placeholder page two</text>
  <text x="300" y="600" text-anchor="middle" font-family="serif" font-size="28"><tspan x="300" dy="0">Two lines of</tspan><tspan x="300" dy="36">placeholder text</tspan></text>
</svg>
</body></html>`;
}

/** D: a standalone SVG file: one page. */
export function standaloneSvg(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg ${SVG} xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 400 300" width="400" height="300">
  <defs><radialGradient id="glow"><stop offset="0" stop-color="#ff0"/><stop offset="1" stop-color="#f80"/></radialGradient>
  <path id="curve" d="M40 200 Q200 40 360 200"/></defs>
  <rect width="400" height="300" fill="url(#glow)"/>
  <use xlink:href="#curve" stroke="#000" fill="none" stroke-width="3"/>
  <text font-size="22" font-family="Patrick Hand, cursive"><textPath href="#curve">Placeholder single illustration</textPath></text>
</svg>`;
}

/** An SVG with an internal entity (entity expansion is never allowed). */
export function entitySvg(): string {
  return `<?xml version="1.0"?>
<!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]>
<svg ${SVG}><text>&b;</text></svg>`;
}

/**
 * E: hostile content of every kind, plus a probe that reports what the ORIGINAL can reach
 * when it runs in the admin sandbox (it writes into #probe, inside the frame).
 */
export function hostileManga(): string {
  return `<!DOCTYPE html><html><head>
<link rel="stylesheet" href="https://example.org/evil.css">
<style>
  @import url("https://example.org/import.css");
  .p { background-image: url("https://example.org/track.png"); position: fixed; z-index: 2147483647; width: expression(alert(1)); }
  html.dark .p { color: #fff; }
  .q { color: red; }
</style>
<script>window.__evil = 1;</script>
</head><body>
<pre id="probe">probe pending</pre>
<section data-page="1" class="p">
  <svg ${SVG} viewBox="0 0 400 400" onload="alert(1)">
    <script>alert(1)</script>
    <a href="javascript:alert(1)"><text x="10" y="40">Placeholder link text</text></a>
    <use href="https://example.org/sprite.svg#x"/>
    <image href="https://example.org/tracker.png" width="10" height="10"/>
    <image href="data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+" width="10" height="10"/>
    <rect width="10" height="10" fill="url(https://example.org/p.svg#g)"/>
    <animate attributeName="href" to="javascript:alert(1)"/>
    <set attributeName="fill" to="red"/>
    <foreignObject width="200" height="100"><form action="https://example.org"><input name="x"></form><iframe src="https://example.org"></iframe><div class="q" onclick="alert(1)">Placeholder safe text</div></foreignObject>
    <feImage href="https://example.org/x.png"/>
  </svg>
  <img src="https://example.org/a.png" onerror="alert(1)">
  <object data="https://example.org/x.swf"></object><embed src="https://example.org/y">
  <iframe srcdoc="<script>alert(1)</script>"></iframe>
  <div style="position:fixed; top:0; left:0; z-index:2147483647; background:url(https://example.org/z.png)">Placeholder overlay text</div>
</section>
<script>
  const out = [];
  try { out.push("cookie:" + (document.cookie === "" ? "empty" : "READABLE")); } catch (e) { out.push("cookie:blocked"); }
  try { localStorage.setItem("x", "1"); out.push("storage:READABLE"); } catch (e) { out.push("storage:blocked"); }
  try { out.push("parent:" + (parent.document ? "READABLE" : "none")); } catch (e) { out.push("parent:blocked"); }
  out.push("origin:" + origin);
  document.getElementById("probe").textContent = out.join(" ");
  fetch("/api/health").then(() => { document.getElementById("probe").textContent += " fetch:REACHED"; }, () => { document.getElementById("probe").textContent += " fetch:blocked"; });
</script>
</body></html>`;
}

/**
 * F: the structure of the owner's chapters, with FABRICATED placeholder content only:
 * article.pg pages carrying data-n and page ids; a hidden SVG of shared definitions (a halftone
 * pattern and a linear gradient) used by every page through url(#id); a responsive panel grid
 * with full-width panels, container-relative sizing (container-type, cqw, @container) and
 * clamp(); absolutely positioned dialogue; speech and thought bubbles whose tails are drawn by
 * ::before and ::after; SVG transforms, viewBox and preserveAspectRatio; Bangers and Patrick
 * Hand; and the file's own JavaScript navigation.
 */
export function gridManga(pages = 2, panelsPerPage = [3, 4]): string {
  const panel = (page: number, n: number, wide: boolean) => `
    <div class="panel${wide ? " wide" : ""}" data-n="${n}">
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" class="art">
        <rect width="400" height="260" fill="url(#sky)"/>
        <rect width="400" height="260" fill="url(#halftone)" opacity="0.5"/>
        <g transform="translate(200 150) rotate(-8) scale(1.2)">
          <circle r="${30 + n * 4}" fill="#f4c542" stroke="#111" stroke-width="4"/>
          <path d="M-40 40 Q0 70 40 40" fill="none" stroke="#111" stroke-width="5"/>
        </g>
      </svg>
      <p class="say" style="left: 6%; top: 8%">Placeholder line ${page}.${n}</p>
      ${n % 2 === 0 ? `<p class="think" style="right: 6%; bottom: 10%">नमुना सोच ${page}.${n}</p>` : ""}
      <span class="sfx">BAM ${n}</span>
    </div>`;
  const articles = Array.from({ length: pages }, (_, i) => {
    const count = panelsPerPage[i % panelsPerPage.length]!;
    const panels = Array.from({ length: count }, (_, j) => panel(i + 1, j + 1, j === 0)).join("");
    return `<article class="pg" id="page-${i + 1}" data-n="${i + 1}">
    <h2 class="pg-title">Placeholder page ${i + 1}</h2>
    <div class="grid">${panels}</div>
  </article>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="ne"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Placeholder grid manga</title>
<link href="https://fonts.googleapis.com/css2?family=Bangers&family=Patrick+Hand&display=swap" rel="stylesheet">
<style>
  :root { --ink: #111; --paper: #fffdf5; }
  body { margin: 0; background: #ddd; font-family: "Patrick Hand", cursive; }
  .pg { container-type: inline-size; max-width: 760px; margin: 0 auto 24px; background: var(--paper); padding: 12px; }
  .pg-title { font-family: Bangers, cursive; font-size: clamp(18px, 5cqw, 40px); margin: 0 0 8px; letter-spacing: 1px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .panel { position: relative; aspect-ratio: 400 / 260; border: 3px solid var(--ink); overflow: hidden; container-type: inline-size; }
  .panel.wide { grid-column: 1 / -1; }
  .panel svg.art { display: block; width: 100%; height: 100%; }
  .say, .think { position: absolute; margin: 0; max-width: 55%; padding: 0.4em 0.7em; background: #fff; border: 2px solid var(--ink); font-size: clamp(11px, 4.2cqw, 20px); line-height: 1.2; }
  .say { border-radius: 1em; }
  .say::after { content: ""; position: absolute; left: 18%; bottom: -12px; border-width: 12px 8px 0; border-style: solid; border-color: var(--ink) transparent transparent; }
  .think { border-radius: 50%; }
  .think::before, .think::after { content: ""; position: absolute; background: #fff; border: 2px solid var(--ink); border-radius: 50%; }
  .think::before { width: 12px; height: 12px; right: 20%; bottom: -16px; }
  .think::after { width: 7px; height: 7px; right: 14%; bottom: -26px; }
  .sfx { position: absolute; right: 4%; top: 4%; font-family: Bangers, cursive; font-size: 7cqw; color: #c00; transform: rotate(-10deg); }
  @container (min-width: 500px) { .pg-title { color: rgb(20, 40, 160); } }
  @media (max-width: 480px) { .grid { grid-template-columns: 1fr; } }
  .controls { position: fixed; bottom: 8px; left: 50%; }
</style></head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <pattern id="halftone" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <circle cx="4" cy="4" r="1.6" fill="#000"/>
    </pattern>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop offset="0" stop-color="#8ec5ff"/><stop offset="1" stop-color="#fff6d8"/>
    </linearGradient>
  </defs>
</svg>
${articles}
<div class="controls"><button id="prev" type="button">‹</button><button id="next" type="button">›</button></div>
<script>
  const pages = [...document.querySelectorAll("article.pg")]; let at = 0;
  const show = (i) => { at = Math.max(0, Math.min(pages.length - 1, i)); pages[at].scrollIntoView(); };
  document.getElementById("next").onclick = () => show(at + 1);
  document.getElementById("prev").onclick = () => show(at - 1);
</script>
</body></html>`;
}

/**
 * Long imported pages (P7-5 Batch C reader checks): three panels of 400 px each, so a page is
 * about 1,330 px tall, much taller than the screen. Text in fixed pixels (16 px on 20 px lines),
 * as in the owner's report, so zoom can be measured. Every bubble starts with "J" and "j"
 * (the clipped-letter check), in three common bubble styles: padded with overflow hidden,
 * italic, and tight with negative letter spacing. A grey band behind the page number comes
 * from the file itself. FABRICATED placeholder text only.
 */
export function tallManga(pages = 3): string {
  const styles = ["", " tilt", " tight"];
  const panel = (page: number, n: number) => `
    <div class="panel">
      <svg viewBox="0 0 400 300" preserveAspectRatio="none" class="art">
        <rect width="400" height="300" fill="#8ec5ff"/>
        <circle cx="200" cy="170" r="${40 + n * 6}" fill="#f4c542" stroke="#111" stroke-width="4"/>
      </svg>
      <p class="say${styles[(n - 1) % styles.length]}">Jj placeholder ${page}.${n}: just jotted</p>
    </div>`;
  const articles = Array.from(
    { length: pages },
    (_, i) => `<article class="pg" id="page-${i + 1}">
    <h2 class="pg-title">Placeholder tall page ${i + 1}</h2>
    ${[1, 2, 3].map((n) => panel(i + 1, n)).join("")}
    <p class="pg-num">${i + 1}</p>
  </article>`,
  ).join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Placeholder tall manga</title>
<link href="https://fonts.googleapis.com/css2?family=Bangers&family=Patrick+Hand&display=swap" rel="stylesheet">
<style>
  body { margin: 0; background: #ddd; font-family: "Patrick Hand", cursive; font-size: 16px; }
  .pg { width: 640px; max-width: 100%; box-sizing: border-box; margin: 0 auto 24px; background: #fffdf5; padding: 12px; }
  .pg-title { font-family: Bangers, cursive; font-size: 28px; line-height: 36px; margin: 0 0 8px; }
  .panel { position: relative; height: 400px; border: 3px solid #111; margin-bottom: 8px; overflow: hidden; }
  .panel svg.art { display: block; width: 100%; height: 100%; }
  .say { position: absolute; left: 10px; top: 10px; margin: 0; max-width: 70%; padding: 2px 4px; background: #fff; border: 2px solid #111; border-radius: 12px; overflow: hidden; font-size: 16px; line-height: 20px; }
  .say.tilt { font-style: italic; }
  .say.tight { padding: 2px 0; letter-spacing: -0.5px; }
  .pg-num { margin: 0; padding: 4px 0; text-align: center; background: #bbb; font-size: 14px; line-height: 16px; }
</style></head>
<body>
${articles}
</body></html>`;
}
