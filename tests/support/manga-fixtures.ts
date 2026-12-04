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
