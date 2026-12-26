import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { describeMeasure, measure, V1_LIMITS } from "../e2e/support/performance";
import sharp from "sharp";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  bareSvgManga,
  containerManga,
  dataPageManga,
  entitySvg,
  gridManga,
  hostileManga,
  standaloneSvg,
} from "../tests/support/manga-fixtures";
import { buildPdf } from "../tests/support/media-fixtures";
import {
  answer,
  createWork,
  openTab,
  publishableKey,
  quote,
  signInWithCode,
  sql,
  supabaseUrl,
} from "./support";
import { captureBaseline } from "./design-baseline";

/**
 * Phase 3 M5 checkpoint 3 against the LOCAL stack: the HTML/SVG manga importer. Inert parsing
 * and conversion in the browser, the dry run (nothing sent), the server's re-validation (a
 * tampered page is refused and cleaned up), private storage of the original and the page
 * files, the isolated original view, fidelity, and the confirmation gate. FABRICATED
 * placeholder manga only (tests/support/manga-fixtures.ts). Never run against a hosted project.
 */

const run = Date.now();
const work = { slug: `e2e-manga-${run}`, title: "नमुना मङ्गा (placeholder manga)", id: "" };
const chapters: Record<string, string> = {};
const STORAGE = "test-results/e2e-auth-manga-session.json";
const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;

test.describe.configure({ mode: "serial" });
test.setTimeout(150_000);

const sha256 = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");
const file = (name: string, text: string, mimeType = "text/html") => ({
  name,
  mimeType,
  buffer: Buffer.from(text, "utf8"),
});

function record(testInfo: TestInfo, name: string, value: unknown) {
  void testInfo.attach(name, {
    body: JSON.stringify(value, null, 2),
    contentType: "application/json",
  });
  process.stdout.write(`[measure] ${name}: ${JSON.stringify(value)}\n`);
}

const counts = () =>
  sql(
    "select (select count(*) from public.media) || '/' || (select count(*) from storage.objects where bucket_id = 'media-private')",
  );

function draft(sectionId: string) {
  return JSON.parse(
    sql(
      `select json_build_object('version', version, 'doc', manga_doc, 'confirmed', import_confirmed_version)::text from public.work_section_drafts where section_id = ${quote(sectionId)}`,
    ),
  ) as {
    version: number;
    doc: {
      pages: { id: string; tree: string }[];
      media: string[];
      style: string;
      import: {
        original: string;
        sha256: string;
        warnings: string[];
        rule: string;
        format: string;
      };
    };
    confirmed: number | null;
  };
}

/**
 * Watches requests to hosts other than the local app. The original's own outside links run
 * inside the sandbox frame; each must be refused by the browser before it is sent (its CSP, or
 * the same-origin rule for SVG <use>: reasons "csp" and "origin"), none may
 * complete, and our own pages must never attempt any.
 */
function watchOutside(page: Page) {
  const isOutside = (url: string) =>
    /^https?:/.test(url) && !["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  const seen = {
    fromOurPages: [] as string[],
    fromOriginal: [] as string[],
    blocked: [] as string[],
    other: [] as string[],
    finished: [] as string[],
  };
  page.on("request", (request) => {
    if (!isOutside(request.url())) return;
    const frame = request.frame();
    const fromOriginal = frame !== page.mainFrame() && /\/sandbox$/.test(frame.url());
    (fromOriginal ? seen.fromOriginal : seen.fromOurPages).push(request.url());
  });
  page.on("requestfailed", (request) => {
    if (!isOutside(request.url())) return;
    const reason = request.failure()?.errorText ?? "";
    (/BLOCKED_BY_CSP|^csp$|^origin$/i.test(reason) ? seen.blocked : seen.other).push(
      `${request.url()} ${reason}`,
    );
  });
  page.on("requestfinished", (request) => {
    if (isOutside(request.url())) seen.finished.push(request.url());
  });
  return {
    seen,
    async verify() {
      expect(seen.fromOurPages).toEqual([]);
      await expect
        .poll(() => seen.blocked.length + seen.other.length)
        .toBe(seen.fromOriginal.length);
      expect(seen.other).toEqual([]);
      expect(seen.finished).toEqual([]);
    },
  };
}

async function addChapter(page: Page, slug: string) {
  await page.goto(`/admin/works/${work.id}`);
  await page.getByLabel("Chapter title").fill(`नमुना अध्याय ${slug} (placeholder)`);
  await page.getByLabel("Chapter web address").fill(slug);
  await page.getByRole("button", { name: "Add chapter" }).click();
  await expect(page).toHaveURL(/\/chapters\/[0-9a-f-]{36}$/);
  chapters[slug] = new URL(page.url()).pathname.split("/").pop()!;
}

async function importInto(page: Page, slug: string, upload: ReturnType<typeof file>) {
  await page.goto(`/admin/works/${work.id}/chapters/${chapters[slug]}`);
  const importer = page.getByTestId("manga-importer");
  await expect(importer.getByLabel("HTML or SVG manga file")).toBeEnabled();
  await importer.getByLabel("HTML or SVG manga file").setInputFiles(upload);
  await expect(importer.getByTestId("import-result")).toBeVisible();
  const replaces = (draft(chapters[slug]!).doc?.pages.length ?? 0) > 0;
  await importer.getByRole("button", { name: /^Import \d+ pages? into this chapter$/ }).click();
  // Replacing pages asks first; a first import does not.
  if (replaces) await answer(page);
  const outcome = importer.locator("[data-testid=import-done], [data-testid=import-failed]");
  await expect(outcome).toBeVisible({ timeout: 120_000 });
  return {
    ok: (await outcome.getAttribute("data-testid")) === "import-done",
    message: (await outcome.textContent()) ?? "",
  };
}

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test("set up: a placeholder manga work with chapters", async ({ page, context }) => {
  await signInWithCode(page);
  await page.goto("/admin/works/new");
  work.id = await createWork(page, { ...work, kind: "manga", lang: "mixed" });
  // A manga work has no text of its own: its page opens on the chapters.
  await expect(page.getByTestId("chapters-panel")).toBeVisible();
  for (const slug of ["one", "two", "three"]) await addChapter(page, slug);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE, viewport: { width: 1600, height: 1100 } });

  test("dry run: converts in the browser, reports without the work's text, sends nothing", async ({
    page,
  }) => {
    await page.goto("/admin/media/manga-check");
    const importer = page.getByTestId("manga-importer");
    await expect(importer.getByLabel("HTML or SVG manga file")).toBeEnabled();
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" || !request.url().startsWith(new URL(page.url()).origin)) {
        sent.push(`${request.method()} ${request.url()}`);
      }
    });

    await importer
      .getByLabel("HTML or SVG manga file")
      .setInputFiles(file("placeholder-a.html", dataPageManga(3)));
    await expect(importer.getByRole("heading", { name: "Found 3 pages" })).toBeVisible();
    await expect(importer.getByLabel("How pages were found")).toHaveValue("data-page");
    const report = JSON.parse(
      (await importer.getByTestId("import-report").textContent()) ?? "{}",
    ) as {
      rule: string;
      rules: string[];
      stats: { pages: number };
      report: { level: string; code: string; message: string }[];
    };
    expect(report.rules).toEqual(["data-page", "containers", "svg"]);
    const codes = (level: string) =>
      report.report.filter((r) => r.level === level).map((r) => r.code);
    expect(codes("info")).toEqual(expect.arrayContaining(["script", "font-mapped", "font-link"]));
    expect(codes("warning")).toEqual(
      expect.arrayContaining([
        "font-substituted",
        "animation",
        "position",
        "z-index",
        "css-import",
        "font-face",
      ]),
    );
    const technical = (await importer.getByTestId("import-report").textContent()) ?? "";
    expect(technical).not.toMatch(/Placeholder speech|नमुना|PLACEHOLDER/);

    // The converted page: text exactly as written (double space kept), hidden page shown.
    const converted = importer.getByTestId("manga-page");
    await expect(converted).toContainText("Placeholder speech, page 1.");
    expect(await converted.locator(".caption").textContent()).toBe(
      "नमुना  कथन, पृष्ठ 1 (placeholder)",
    );
    expect((await converted.boundingBox())!.height).toBeGreaterThan(100);
    await importer.getByRole("button", { name: "Next page" }).click();
    await expect(converted).toContainText("Placeholder speech, page 2.");

    // Other structures.
    const check = async (name: string, text: string, mime: string) => {
      await importer.getByLabel("HTML or SVG manga file").setInputFiles(file(name, text, mime));
      return JSON.parse((await importer.getByTestId("import-report").textContent()) ?? "{}") as {
        rule?: string;
        stats?: { pages: number };
        error?: string;
      };
    };
    expect(await check("b.html", containerManga(), "text/html")).toMatchObject({
      rule: "containers",
      stats: { pages: 2 },
    });
    expect(await check("c.html", bareSvgManga(), "text/html")).toMatchObject({
      rule: "svg",
      stats: { pages: 2 },
    });
    expect(await check("d.svg", standaloneSvg(), "image/svg+xml")).toMatchObject({
      rule: "standalone-svg",
      stats: { pages: 1 },
    });
    expect((await check("e.svg", entitySvg(), "image/svg+xml")).error).toMatch(
      /DOCTYPE or entities/,
    );
    await expect(importer.getByTestId("import-error")).toBeVisible();
    expect(sent).toEqual([]);
  });

  test("dry run of the chapters' structure: article.pg pages, shared defs, grid, container units, bubble tails", async ({
    page,
    browser,
  }, testInfo) => {
    await page.goto("/admin/media/manga-check");
    const importer = page.getByTestId("manga-importer");
    await expect(importer.getByLabel("HTML or SVG manga file")).toBeEnabled();
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") posts.push(request.url());
    });
    const text = gridManga(2, [3, 4]);
    await importer
      .getByLabel("HTML or SVG manga file")
      .setInputFiles(file("placeholder-grid.html", text));
    await expect(importer.getByRole("heading", { name: "Found 2 pages" })).toBeVisible();
    await expect(importer.getByLabel("How pages were found")).toHaveValue("data-page");
    const report = JSON.parse(
      (await importer.getByTestId("import-report").textContent()) ?? "{}",
    ) as {
      report: { code: string }[];
    };
    const codes = report.report.map((r) => r.code);
    expect(codes).toEqual(
      expect.arrayContaining(["shared-defs", "controls", "script", "font-link"]),
    );
    expect(codes).not.toContain("css-container");
    expect(codes).not.toContain("css-removed");

    const rendered = importer.getByTestId("manga-page");
    const article = rendered.locator("article.pg");
    await expect(article).toHaveCount(1);
    await expect(rendered.locator(".panel")).toHaveCount(3);
    // Shared definitions copied in and referenced; SVG geometry attributes kept.
    await expect(rendered.locator("pattern#s-halftone")).toHaveAttribute(
      "patternTransform",
      "rotate(45)",
    );
    await expect(rendered.locator("linearGradient#s-sky")).toHaveCount(1);
    const art = rendered.locator(".panel.wide svg.art");
    await expect(art).toHaveAttribute("preserveAspectRatio", "xMidYMid slice");
    await expect(art).toHaveAttribute("viewBox", "0 0 400 260");
    await expect(art.locator("rect").first()).toHaveAttribute("fill", "url(#s-sky)");
    await expect(art.locator("rect").nth(1)).toHaveAttribute("fill", "url(#s-halftone)");
    await expect(art.locator("g")).toHaveAttribute(
      "transform",
      "translate(200 150) rotate(-8) scale(1.2)",
    );
    // The file's navigation is gone; the importer's own controls remain.
    expect(await rendered.locator("button, script, nav").count()).toBe(0);

    const css = (selector: string, pseudo: string | null, property: string) =>
      rendered
        .locator(selector)
        .first()
        .evaluate((el, [p, prop]) => getComputedStyle(el, p).getPropertyValue(prop!), [
          pseudo,
          property,
        ] as const);
    // Grid: the wide panel spans both columns.
    const wide = (await rendered.locator(".panel.wide").boundingBox())!;
    const second = (await rendered.locator(".panel").nth(1).boundingBox())!;
    expect(second.width).toBeLessThan(wide.width * 0.6);
    expect(wide.width).toBeGreaterThan(200);
    // Container units, clamp() and @container.
    const title = Number.parseFloat(await css(".pg-title", null, "font-size"));
    expect(title).toBeGreaterThanOrEqual(18);
    expect(title).toBeLessThanOrEqual(40);
    expect(await css(".pg-title", null, "color")).toBe("rgb(20, 40, 160)");
    expect(await css(".pg-title", null, "font-family")).toMatch(/Bangers/i);
    expect(await css(".say", null, "font-family")).toMatch(/Patrick/i);
    expect(await css(".panel", null, "container-type")).toBe("inline-size");
    // Dialogue positioned absolutely; tails drawn by ::before / ::after.
    expect(await css(".say", null, "position")).toBe("absolute");
    expect(await css(".say", "::after", "content")).toBe('""');
    expect(await css(".say", "::after", "border-top-width")).toBe("12px");
    expect(await css(".think", "::before", "width")).toBe("12px");
    expect(await css(".think", "::after", "width")).toBe("7px");
    // Shorthands written with var() (borders, the tail's colour) are kept.
    expect(await css(".panel", null, "border-top-width")).toBe("3px");
    expect(await css(".say", null, "border-top-color")).toBe("rgb(17, 17, 17)");
    expect(await css(".say", "::after", "border-top-color")).toBe("rgb(17, 17, 17)");
    expect(await css(".say", "::after", "border-left-color")).toBe("rgba(0, 0, 0, 0)");

    // Fidelity of the drawing (pattern, gradient, transforms, preserveAspectRatio) against the
    // original rendered on its own, at the same size.
    const original = await browser.newPage();
    await original.route(/^https?:/, (route) => route.abort());
    await original.setContent(text);
    const box = (await art.boundingBox())!;
    await original.evaluate(
      (width) => {
        for (const element of document.querySelectorAll<HTMLElement>(".panel.wide")) {
          element.style.width = `${width}px`;
        }
      },
      Math.round(box.width) + 6,
    );
    const grey = async (png: Buffer) =>
      sharp(png).resize(320, 208, { fit: "fill" }).greyscale().raw().toBuffer();
    const [a, b] = await Promise.all([
      original.locator(".panel.wide svg.art").first().screenshot().then(grey),
      art.screenshot().then(grey),
    ]);
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff += Math.abs(a[i]! - b[i]!);
    const mean = Number((diff / a.length / 255).toFixed(4));
    record(testInfo, "fidelity: grid panel drawing, mean pixel difference (0–1)", mean);
    expect(mean).toBeLessThan(0.03);
    await original.close();

    // Layout: the whole page is shown (no clipping below the first panel), the arrows sit in
    // gutters left and right of the page, centred in the visible area, and are disabled at
    // the ends; the same holds on a phone-sized screen.
    const layout = async () => {
      const shown = importer.getByTestId("manga-page");
      const frame = (await shown.boundingBox())!;
      const content = await shown.evaluate((el) => ({
        scroll: el.scrollHeight,
        client: el.clientHeight,
        last: el.querySelector(".panel:last-of-type")!.getBoundingClientRect().bottom,
        bottom: el.getBoundingClientRect().bottom,
      }));
      expect(content.scroll).toBeLessThanOrEqual(content.client + 1);
      expect(content.last).toBeLessThanOrEqual(content.bottom + 1);
      const previous = (await importer
        .getByRole("button", { name: "Previous page" })
        .boundingBox())!;
      const next = (await importer.getByRole("button", { name: "Next page" }).boundingBox())!;
      expect(previous.x + previous.width).toBeLessThanOrEqual(frame.x + 1);
      expect(next.x).toBeGreaterThanOrEqual(frame.x + frame.width - 1);
      return { frame, previous, next };
    };
    await expect(importer.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await layout();
    await importer.getByRole("button", { name: "Next page" }).click();
    await expect(importer.getByTestId("manga-page").locator(".panel")).toHaveCount(4);
    await expect(importer.getByTestId("page-counter")).toHaveText("Page 2 of 2");
    await expect(importer.getByRole("button", { name: "Next page" })).toBeDisabled();
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: viewport.width, height: 700 });
    await importer.getByTestId("manga-page").evaluate((el) => {
      const box = el.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + box.top + box.height / 2 - window.innerHeight / 2);
    });
    const { previous } = await layout();
    const middle = previous.y + previous.height / 2;
    expect(Math.abs(middle - 350)).toBeLessThan(30);
    await page.setViewportSize({ width: 390, height: 844 });
    const phone = await layout();
    expect(phone.frame.width).toBeGreaterThan(220);
    await page.setViewportSize(viewport);
    expect(posts).toEqual([]);
  });

  test("import: original kept byte for byte and private, pages stored, nothing public", async ({
    page,
  }, testInfo) => {
    const text = dataPageManga(3);
    const before = counts();
    const outcome = await importInto(page, "one", file("placeholder-a.html", text));
    expect(outcome.ok, outcome.message).toBe(true);
    record(testInfo, "import: 3-page HTML", outcome.message);

    const d = draft(chapters.one!);
    expect(d.doc.pages.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    expect(d.doc.import).toMatchObject({ format: "html", rule: "data-page", sha256: sha256(text) });
    expect(d.doc.import.warnings.length).toBeGreaterThan(0);
    expect(d.confirmed).toBeNull();
    const original = sql(
      `select kind || '|' || role || '|' || mime || '|' || sha256 || '|' || private_path || '|' || bytes from public.media where id = ${quote(d.doc.import.original)}`,
    ).split("|");
    expect(original).toEqual([
      "html",
      "original",
      "text/html",
      sha256(text),
      `originals/${d.doc.import.original}.html`,
      String(Buffer.byteLength(text)),
    ]);
    expect(
      sql(
        `select count(*) from public.media where original_id = ${quote(d.doc.import.original)} and role = 'page_tree' and kind = 'page_tree'`,
      ),
    ).toBe("4");
    // OI-34 R1: the draft's media list is built on the server, exactly the page trees and the
    // stylesheet this import created (the import request has no media field; zod drops extras).
    expect(
      sql(
        `select (select string_agg(m, ',' order by m) from public.work_section_drafts d, jsonb_array_elements_text(d.manga_doc -> 'media') m where d.section_id = ${quote(chapters.one!)}) = (select string_agg(id::text, ',' order by id::text) from public.media where original_id = ${quote(d.doc.import.original)} and role = 'page_tree')`,
      ),
    ).toBe("t");
    expect(
      sql(
        `select count(*) from storage.objects where bucket_id = 'media-private' and metadata->>'cacheControl' = 'no-cache' and name in (select private_path from public.media where id = ${quote(d.doc.import.original)} or original_id = ${quote(d.doc.import.original)})`,
      ),
    ).toBe("5");
    const [rows, objects] = before.split("/").map(Number);
    expect(counts()).toBe(`${rows! + 5}/${objects! + 5}`);

    // The original download: byte for byte, attachment.
    const download = await page.request.get(`/admin/media/${d.doc.import.original}/original`);
    expect(download.status()).toBe(200);
    expect(sha256(await download.body())).toBe(sha256(text));
    expect(download.headers()["content-disposition"]).toMatch(
      /^attachment; filename="placeholder-a\.html"/,
    );

    // Visitors: no page file through the route or straight from Storage.
    for (const id of [d.doc.pages[0]!.tree, d.doc.style, d.doc.import.original]) {
      expect((await fetch(`${BASE}/media/${id}`)).status).toBe(404);
    }
    for (const path of [
      `derived/${d.doc.pages[0]!.tree}.json`,
      `originals/${d.doc.import.original}.html`,
    ]) {
      const direct = await fetch(
        `${supabaseUrl()}/storage/v1/object/authenticated/media-private/${path}`,
        {
          headers: { apikey: publishableKey() },
        },
      );
      expect(direct.status).toBeGreaterThanOrEqual(400);
    }
  });

  test("review: the imported page renders with the site's fonts and no outside requests", async ({
    page,
  }) => {
    const outside = watchOutside(page);
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.one}`);
    await expect(page.getByTestId("imported")).toBeVisible();
    const rendered = page.getByTestId("compare").getByTestId("manga-page");
    await expect(rendered).toContainText("Placeholder speech, page 1.");
    expect(await rendered.locator(".caption").textContent()).toBe("नमुना  कथन, पृष्ठ 1 (placeholder)");
    const bubble = rendered.locator(".bubble");
    expect(await bubble.evaluate((el) => getComputedStyle(el).position)).toBe("absolute");
    expect(await bubble.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Patrick/i);
    expect(await bubble.evaluate((el) => getComputedStyle(el).zIndex)).toBe("100");
    expect(
      await rendered.evaluate(
        (el) => el.querySelectorAll("script, iframe, object, embed, form, link, style").length,
      ),
    ).toBe(0);
    // Ids are prefixed per page, and references follow them.
    expect(await rendered.locator("#p1-sky").count()).toBe(1);
    expect(await rendered.locator("rect").first().getAttribute("fill")).toBe("url(#p1-sky)");
    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page.getByTestId("compare").getByTestId("manga-page")).toContainText(
      "Placeholder speech, page 2.",
    );
    await outside.verify();
  });

  test("the original is isolated: no cookies, storage, parent or network", async ({
    page,
    browser,
  }) => {
    const outcome = await importInto(page, "two", file("placeholder-hostile.html", hostileManga()));
    expect(outcome.ok, outcome.message).toBe(true);
    const d = draft(chapters.two!);
    const outside = watchOutside(page);
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.two}`);
    const probe = page.frameLocator("[data-testid=original-frame]").locator("#probe");
    await expect(probe).toContainText("fetch:", { timeout: 15_000 });
    const result = (await probe.textContent()) ?? "";
    expect(result).not.toMatch(/READABLE|REACHED/);
    expect(result).toContain("origin:null");
    expect(result).toContain("fetch:blocked");
    // The hostile original really tries to reach outside hosts, and every attempt is refused.
    await expect.poll(() => outside.seen.fromOriginal.length).toBeGreaterThan(0);
    await outside.verify();
    expect(outside.seen.blocked.join(" ")).toMatch(/example\.org/);

    // The imported page keeps only the safe text.
    const rendered = page.getByTestId("compare").getByTestId("manga-page");
    await expect(rendered).toContainText("Placeholder safe text");
    await expect(rendered).toContainText("Placeholder overlay text");
    expect(
      await rendered.evaluate(
        (el) =>
          el.querySelectorAll(
            "script, iframe, object, embed, form, input, a, animate, set, feImage, use, image, img",
          ).length,
      ),
    ).toBe(0);
    const html = await rendered.innerHTML();
    expect(html).not.toMatch(/example\.org|javascript:|onload|onclick|onerror|expression/);
    expect(await rendered.locator(".q").evaluate((el) => getComputedStyle(el).color)).toBe(
      "rgb(255, 0, 0)",
    );
    expect(d.doc.import.warnings.length).toBeGreaterThan(5);

    // The sandbox route: headers; visitors and administrators without MFA never get it.
    const path = `/admin/media/${d.doc.import.original}/sandbox`;
    const response = await page.request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-security-policy"]).toBe(
      "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'",
    );
    expect(response.headers()["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers()["cache-control"]).toBe("private, no-store");
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect((await page.request.get(`/admin/media/${d.doc.pages[0]!.tree}/sandbox`)).status()).toBe(
      404,
    );
    expect((await page.request.get(`/admin/media/${randomUUID()}/sandbox`)).status()).toBe(404);
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const anonymous = await visitor.request.get(path, { maxRedirects: 0 });
    expect(anonymous.status()).toBe(303);
    expect(anonymous.headers().location).toMatch(/\/admin\/login$/);
    await visitor.close();
    // Every other page keeps X-Frame-Options: DENY.
    expect((await page.request.get("/admin/media")).headers()["x-frame-options"]).toBe("DENY");
  });

  test("a page changed after conversion is refused by the server and nothing is kept", async ({
    page,
  }) => {
    const before = counts();
    let tampered = false;
    await page.route("**/storage/v1/object/media-private/derived/*.json", async (route) => {
      if (tampered) return route.continue();
      tampered = true;
      const evil = {
        v: 1,
        kind: "page",
        id: "p1",
        w: 10,
        h: 10,
        root: { t: "svg", c: [{ t: "script", c: ["alert(1)"] }] },
      };
      await route.continue({ postData: JSON.stringify(evil) });
    });
    const outcome = await importInto(page, "three", file("placeholder-c.html", bareSvgManga()));
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toMatch(/did not pass the safety checks.*Nothing was saved/);
    expect(tampered).toBe(true);
    expect(counts()).toBe(before);
    expect(draft(chapters.three!).doc.pages).toEqual([]);
    await page.unroute("**/storage/v1/object/media-private/derived/*.json");
  });

  test("fidelity: imported pages match the original drawings", async ({
    page,
    browser,
  }, testInfo) => {
    const text = bareSvgManga();
    const outcome = await importInto(page, "three", file("placeholder-c.html", text));
    expect(outcome.ok, outcome.message).toBe(true);
    const originalPage = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
    await originalPage.setContent(text);
    const results: Record<string, number> = {};
    for (const n of [1, 2]) {
      await page.goto(`/admin/works/${work.id}/chapters/${chapters.three}?page=${n}`);
      const rendered = page.getByTestId("compare").getByTestId("manga-page");
      await expect(rendered.locator("svg")).toBeVisible();
      const original = originalPage.locator("body > svg").nth(n - 1);
      expect((await rendered.textContent())?.trim()).toBe((await original.textContent())?.trim());
      const grey = async (png: Buffer) =>
        sharp(png)
          .resize(400, n === 1 ? 280 : 600, { fit: "fill" })
          .greyscale()
          .raw()
          .toBuffer();
      const [a, b] = await Promise.all([
        grey(await original.screenshot()),
        grey(await rendered.screenshot()),
      ]);
      let diff = 0;
      for (let i = 0; i < a.length; i += 1) diff += Math.abs(a[i]! - b[i]!);
      results[`page${n}`] = Number((diff / a.length / 255).toFixed(4));
      expect(results[`page${n}`]!).toBeLessThan(0.03);
    }
    record(testInfo, "fidelity: mean pixel difference (0–1)", results);
    await originalPage.close();
  });

  test("confirmation: warnings must be acknowledged; a new import withdraws it", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.one}`);
    const gate = page.getByTestId("import-confirmation");
    await expect(gate).toHaveAttribute("data-confirmed", "no");
    await gate.getByRole("button", { name: "Confirm the imported appearance" }).click();
    await expect(gate.getByRole("alert")).toHaveText(
      "Review the warnings and tick the box to acknowledge them first.",
    );
    await gate.getByRole("checkbox").check();
    await gate.getByRole("button", { name: "Confirm the imported appearance" }).click();
    await expect(page.getByTestId("import-confirmation")).toHaveAttribute("data-confirmed", "yes");
    const confirmed = draft(chapters.one!);
    expect(confirmed.confirmed).toBe(confirmed.version);

    const outcome = await importInto(page, "one", file("placeholder-b.html", containerManga()));
    expect(outcome.ok, outcome.message).toBe(true);
    const after = draft(chapters.one!);
    expect(after.version).toBe(confirmed.version + 1);
    expect(after.confirmed).toBeNull();
    expect(after.doc.import.rule).toBe("containers");
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.one}`);
    await expect(page.getByTestId("import-confirmation")).toHaveAttribute("data-confirmed", "no");
    // Earlier pages stay referenced by the history (revisions), so nothing was deleted.
    expect(
      Number(
        sql(
          `select count(*) from public.work_revisions where section_id = ${quote(chapters.one!)} and manga_doc is not null`,
        ),
      ),
    ).toBeGreaterThanOrEqual(2);
  });

  test("reader: draft preview, publication gate, visitor reading, unpublishing revokes the pages", async ({
    page,
    browser,
  }) => {
    await addChapter(page, "four");
    const outcome = await importInto(
      page,
      "four",
      file("placeholder-grid.html", gridManga(3, [3, 4, 2])),
    );
    expect(outcome.ok, outcome.message).toBe(true);
    const d = draft(chapters.four!);
    const trees = d.doc.pages.map((p) => p.tree);
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    // Its own connection each time: a pooled one that has been idle for about 5 s can be closed by
    // the server at that very moment (OI-S2: Admin auth 49960576415 and 51704296990, idle 5,994
    // and 5,414 ms). What is checked is unchanged: the status a visitor gets.
    const visitorStatus = async (id: string) => {
      const fresh = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const status = (await fresh.request.get(`/media/${id}`)).status();
      await fresh.close();
      return status;
    };
    const direct = async (id: string) =>
      (
        await fetch(
          `${supabaseUrl()}/storage/v1/object/authenticated/media-private/derived/${id}.json`,
          {
            headers: { apikey: publishableKey() },
          },
        )
      ).status;

    // Before publication: nothing for visitors, the publish button waits for the confirmation.
    for (const id of [...trees, d.doc.style]) expect(await visitorStatus(id)).toBe(404);
    const previewUrl = `/admin/works/${work.id}/chapters/${chapters.four}/preview`;
    await page.goto(previewUrl);
    await expect(page.getByTestId("publish-blocked")).toBeVisible();

    // The draft in the real reader (page files through /media, admin only).
    const reader = page.getByTestId("manga-reader");
    // Keys go to the reader only when no form control has the focus (a select would take them).
    const unfocus = () =>
      page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 1 of 3");
    await expect(reader.getByTestId("manga-page")).toContainText("Placeholder page 1");
    // A draft file only the administrator may load is never kept by the browser (C7: files a
    // visitor cannot load are sent no-store; published files stay `private, no-cache`).
    expect((await page.request.get(`/media/${trees[0]}`)).headers()["cache-control"]).toBe(
      "private, no-store",
    );
    await page.keyboard.press("ArrowRight");
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 2 of 3");
    await expect(reader.getByTestId("manga-page")).toContainText("Placeholder page 2");
    await expect(page).toHaveURL(/#p-2$/);
    await page.keyboard.press("End");
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 3 of 3");
    await expect(
      reader.getByTestId("page-frame").getByRole("button", { name: "Next page" }),
    ).toBeDisabled();
    await expect(reader.getByTestId("turn-next")).toBeDisabled();
    await page.keyboard.press("Home");
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 1 of 3");
    // Right to left: the left arrow key and the left control go forward.
    await reader.getByLabel("Reading direction").selectOption("rtl");
    await unfocus();
    await page.keyboard.press("ArrowLeft");
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 2 of 3");
    const forward = (await reader
      .getByTestId("page-frame")
      .getByRole("button", { name: "Next page" })
      .boundingBox())!;
    const pageBox = (await reader.getByTestId("manga-page").boundingBox())!;
    expect(forward.x + forward.width).toBeLessThanOrEqual(pageBox.x + 1);
    await reader.getByLabel("Reading direction").selectOption("ltr");
    await unfocus();
    // Zoom (keys and buttons), theme, page selector, and the scrolling layout.
    await page.keyboard.press("+");
    await expect(reader).toHaveAttribute("data-zoom", "1.25");
    await reader.getByRole("button", { name: "Zoom in" }).click();
    await expect(reader).toHaveAttribute("data-zoom", "1.5");
    await unfocus();
    await page.keyboard.press("0");
    await expect(reader).toHaveAttribute("data-zoom", "1");
    await reader.getByLabel("Theme").selectOption("dark");
    await expect(reader).toHaveAttribute("data-theme", "dark");
    await reader.getByLabel("Page", { exact: true }).selectOption({ label: "3" });
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 3 of 3");
    await reader.getByLabel("Layout").selectOption("vertical");
    await expect(reader.locator("[data-reader-page]")).toHaveCount(3);
    await expect(reader.getByTestId("manga-page")).toHaveCount(3);
    await reader.getByLabel("Layout").selectOption("single");
    // Progress is remembered on the device: an unfinished chapter reopens at its place.
    await reader.getByLabel("Page", { exact: true }).selectOption({ label: "2" });
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 2 of 3");
    await page.goto(previewUrl);
    // The remembered page (2) shows once the reader has started; only then is the address
    // changed, so the jump is a hash change the started reader follows, not a race with it.
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 2 of 3");
    await expect(page).toHaveURL(/#p-2$/);
    // A chapter read to its end opens again at page 1 (P7-5 Batch C, owner 2026-12-17).
    // Read to its end means the bottom of its last page has been on screen (P7-6 A).
    await reader.getByLabel("Page", { exact: true }).selectOption({ label: "3" });
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 3 of 3");
    await page.waitForTimeout(500);
    await reader.getByTestId("reader-end").scrollIntoViewIfNeeded();
    await expect(reader).toHaveAttribute("data-finished", "");
    await page.goto(previewUrl);
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 1 of 3");
    await expect(page).toHaveURL(/#p-1$/);
    await page.goto(`${previewUrl}#p-2`);
    await expect(reader.getByTestId("page-counter")).toHaveText("Page 2 of 3");

    // Confirm, publish the chapter and the work.
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.four}`);
    const gate = page.getByTestId("import-confirmation");
    // Ready once hydrated (a box ticked before hydration could be lost).
    await expect(
      gate.getByRole("button", { name: "Confirm the imported appearance" }),
    ).toBeEnabled();
    if ((await gate.getByRole("checkbox").count()) > 0) await gate.getByRole("checkbox").check();
    await gate.getByRole("button", { name: "Confirm the imported appearance" }).click();
    await expect(page.getByTestId("import-confirmation")).toHaveAttribute("data-confirmed", "yes");
    await page.goto(previewUrl);
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);
    await page.goto(`/admin/works/${work.id}/preview`);
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);
    expect(
      sql(
        `select (published_manga_doc ? 'import')::text || '/' || jsonb_array_length(published_manga_doc -> 'pages') from public.work_sections where id = ${quote(chapters.four!)}`,
      ),
    ).toBe("false/3");

    // A visitor reads the chapter: pages only through the publication-aware route.
    const reading = await visitor.newPage();
    const outside: string[] = [];
    reading.on("request", (request) => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && !["127.0.0.1", "localhost"].includes(url.hostname)) {
        outside.push(request.url());
      }
    });
    await reading.goto(`/en/works/${work.slug}/four`);
    const publicReader = reading.getByTestId("manga-reader");
    await expect(publicReader.getByTestId("manga-page")).toContainText("Placeholder page 1");
    await expect(publicReader.getByTestId("page-counter")).toHaveText("Page 1 of 3");
    await reading.keyboard.press("ArrowRight");
    await expect(publicReader.getByTestId("manga-page")).toContainText("Placeholder page 2");
    await reading.goto(`/ne/works/${work.slug}/four#p-3`);
    await expect(reading.getByTestId("manga-reader").getByTestId("page-counter")).toHaveText(
      "पृष्ठ ३ / ३",
    );
    for (const id of [...trees, d.doc.style]) expect(await visitorStatus(id)).toBe(200);
    expect(await visitorStatus(d.doc.import.original)).toBe(404); // originals never
    expect(outside).toEqual([]);
    const axe = await new AxeBuilder({ page: reading })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .exclude("[data-testid=manga-page]")
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

    // P7-5 Batch C: text the file leaves uncoloured keeps the file's own default in the dark
    // theme, so the white speech and thought bubbles stay readable. The artwork is unchanged:
    // the bubbles look as they do in the light theme, and the reader page is axe-clean.
    const bubbleColours = async (scheme: "light" | "dark") => {
      const context = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        colorScheme: scheme,
      });
      const themed = await context.newPage();
      await themed.goto(`/en/works/${work.slug}/four`);
      const pageTree = themed.getByTestId("manga-reader").getByTestId("manga-page");
      await expect(pageTree).toContainText("Placeholder page 1");
      const colours = await pageTree.evaluate((root) =>
        [...root.querySelectorAll(".say, .think")].map((bubble) => {
          const style = getComputedStyle(bubble);
          return `${style.color} on ${style.backgroundColor}`;
        }),
      );
      const scan = await new AxeBuilder({ page: themed })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .include("[data-testid=manga-reader]")
        .analyze();
      await context.close();
      return { colours, violations: scan.violations.map((v) => `${scheme} ${v.id}`) };
    };
    const light = await bubbleColours("light");
    const dark = await bubbleColours("dark");
    expect(light.colours.length).toBeGreaterThan(0);
    expect(dark.colours).toEqual(light.colours);
    expect([...light.violations, ...dark.violations]).toEqual([]);

    // P7-5 Batch C, phone: the page selector and "Reading options" in one row; the other
    // settings open below it (keyboard too) and every function still works; touch swipes.
    await reading.setViewportSize({ width: 390, height: 844 });
    // This visitor read page 3 above; the reader would rightly reopen there.
    await reading.goto(`/en/works/${work.slug}/four#p-1`);
    const phone = reading.getByTestId("manga-reader");
    await expect(phone.getByTestId("manga-page").first()).toContainText("Placeholder page 1");
    // This visitor has chosen no layout: on a phone the chapter opens in the scroll layout (P7-6 A).
    await expect(phone).toHaveAttribute("data-mode", "vertical");
    const toggle = phone.getByTestId("reader-options-toggle");
    await expect(toggle).toHaveAccessibleName("Reading options");
    await expect(phone.getByLabel("Page", { exact: true })).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const secondary = [
      phone.getByLabel("Layout"),
      phone.getByLabel("Reading direction"),
      phone.getByLabel("Theme"),
      phone.getByRole("button", { name: "Zoom in" }),
      phone.getByRole("button", { name: "Full screen" }),
    ];
    for (const control of secondary) await expect(control).toBeHidden();
    expect((await phone.getByTestId("reader-toolbar").boundingBox())!.height).toBeLessThan(48);
    await toggle.focus();
    await reading.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const control of secondary) await expect(control).toBeVisible();
    await phone.getByLabel("Layout").selectOption("vertical");
    await expect(phone).toHaveAttribute("data-mode", "vertical");
    await phone.getByLabel("Layout").selectOption("single");
    await phone.getByLabel("Theme").selectOption("dark");
    await expect(phone).toHaveAttribute("data-theme", "dark");
    await phone.getByLabel("Theme").selectOption("system");
    await phone.getByRole("button", { name: "Zoom in" }).click();
    await expect(phone).toHaveAttribute("data-zoom", "1.25");
    await phone.getByRole("button", { name: "Zoom out" }).click();
    await expect(phone).toHaveAttribute("data-zoom", "1");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    for (const control of secondary) await expect(control).toBeHidden();
    // A left swipe turns forward (left to right reading).
    await phone.getByTestId("manga-page").scrollIntoViewIfNeeded();
    const art = (await phone.getByTestId("manga-page").boundingBox())!;
    const y = art.y + Math.min(art.height / 2, 200);
    await reading.mouse.move(art.x + art.width * 0.8, y);
    await reading.mouse.down();
    await reading.mouse.move(art.x + art.width * 0.2, y, { steps: 5 });
    await reading.mouse.up();
    await expect(phone.getByTestId("page-counter")).toHaveText("Page 2 of 3");
    // 320 px: nothing scrolls sideways, open or closed; the open settings are axe-clean.
    await reading.setViewportSize({ width: 320, height: 640 });
    await toggle.click();
    expect(
      await reading.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const narrow = await new AxeBuilder({ page: reading })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .include("[data-testid=reader-toolbar]")
      .analyze();
    expect(narrow.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    // Desktop: no disclosure; every control in one row.
    await reading.setViewportSize({ width: 1280, height: 720 });
    await expect(toggle).toBeHidden();
    for (const control of secondary) await expect(control).toBeVisible();
    expect((await phone.getByTestId("reader-toolbar").boundingBox())!.height).toBeLessThan(48);

    // OI-S3 (2026-12-18): from very wide to desktop, the design review's resize. Once the layout
    // has stopped changing (a bounded wait on the sizes, not on the overflow), nothing scrolls
    // sideways inside the reader at 100% and the reader is axe-clean.
    await reading.setViewportSize({ width: 3440, height: 1000 });
    await expect(phone.getByTestId("reader-pages")).toHaveAttribute("data-measured", "");
    await reading.setViewportSize({ width: 1440, height: 900 });
    const steady = await reading.evaluate(async () => {
      const sizes = () => {
        const area = document.querySelector("[data-testid=reader-viewport]")!;
        const boxes = [...document.querySelectorAll("[data-reader-page]")];
        return [area.clientWidth, area.scrollWidth, ...boxes.map((b) => b.clientWidth)].join();
      };
      const start = performance.now();
      let last = sizes();
      let same = 0;
      while (same < 5 && performance.now() - start < 3_000) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const now = sizes();
        same = now === last ? same + 1 : 0;
        last = now;
      }
      return same >= 5;
    });
    expect(steady).toBe(true);
    await expect(phone).toHaveAttribute("data-zoom", "1");
    expect(
      await phone
        .getByTestId("reader-viewport")
        .evaluate((area) => area.scrollWidth - area.clientWidth),
    ).toBeLessThanOrEqual(0);
    const resized = await new AxeBuilder({ page: reading })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .include("[data-testid=manga-reader]")
      .analyze();
    expect(resized.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

    // Phase 7 P7-0 (design-review workflow only): the manga reader, landing and catalogue.
    await captureBaseline(browser, "manga-chapter", `/en/works/${work.slug}/four`);
    await captureBaseline(browser, "manga-work", `/en/works/${work.slug}`);
    await captureBaseline(browser, "manga-catalogue", "/en/manga");

    // Phase 4 AC: a manga chapter within the V1 limits for LCP and CLS (mobile, Slow 4G, 4x
    // CPU). JS (the reader) and fonts (the work's own approved fonts, D6) are this page's
    // content: reported, as on the PDF page.
    const measureContext = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: { width: 412, height: 823 },
    });
    const result = await measure(await measureContext.newPage(), `/en/works/${work.slug}/four`);
    await measureContext.close();
    process.stdout.write(`${describeMeasure(`/en/works/${work.slug}/four (manga)`, result)}
`);
    expect(result.lcpMs, "manga LCP").toBeLessThanOrEqual(V1_LIMITS.lcpMs);
    expect(result.cls, "manga CLS").toBeLessThanOrEqual(V1_LIMITS.cls);

    // Unpublishing the chapter revokes the pages on the next request (route and Storage).
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.four}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Unpublish chapter" }).click();
    await answer(page);
    await expect
      .poll(() =>
        sql(`select status from public.work_sections where id = ${quote(chapters.four!)}`),
      )
      .toBe("draft");
    // A new visitor (its own connections): the earlier visitor's pooled connection has been
    // idle since the measurement, and Node closes an idle connection after 6 s (5 s keep-alive
    // plus 1 s buffer). Reusing it at that moment reset it (Admin auth 49960576415, idle
    // 5,993.8 ms). The check itself is unchanged: every page file must answer 404.
    const after = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    for (const id of [...trees, d.doc.style]) {
      expect((await after.request.get(`/media/${id}`)).status()).toBe(404);
      expect(await direct(id)).toBeGreaterThanOrEqual(400);
    }
    await after.close();
    await reading.goto(`/en/works/${work.slug}/four`);
    await expect(reading.getByTestId("manga-reader")).toHaveCount(0);
    // The administrator still previews the draft.
    expect((await page.request.get(`/media/${trees[0]}`)).status()).toBe(200);
    await visitor.close();
  });

  test("structure: parts, a chapter's part and cover, page order", async ({ page, browser }) => {
    // Parts: add two, move the second up, check the stored order.
    await page.goto(`/admin/works/${work.id}`);
    const parts = page.getByTestId("parts-panel");
    for (const [title, slug] of [
      ["नमुना भाग १ (placeholder part one)", "part-one"],
      ["Placeholder part two", "part-two"],
    ] as const) {
      const form = parts.getByTestId("new-part");
      await expect(form.getByRole("button", { name: "Add part" })).toBeEnabled();
      await form.getByLabel("Part title").fill(title);
      await form.getByLabel("Part web address").fill(slug);
      await form.getByRole("button", { name: "Add part" }).click();
      await expect(form.getByRole("status")).toHaveText("Part added.");
    }
    const order = () =>
      sql(
        `select string_agg(slug, ',' order by position) from public.work_parts where work_id = ${quote(work.id)}`,
      );
    // Wait for the stored result: the form still shows the first "Part added." while the second
    // part saves (owner-authorised test-only correction, 2026-12-18; Batch C report section 3.1).
    await expect.poll(order).toBe("part-one,part-two");
    await expect(page.locator('[data-testid="part-list"][data-ready]')).toBeVisible();
    await parts.getByRole("button", { name: "Move “Placeholder part two” up" }).click();
    await expect.poll(order).toBe("part-two,part-one");
    // OI-36 (M6): one database transaction, one audit entry.
    expect(
      sql(
        `select count(*) from public.audit_log a join public.work_parts p on p.id = a.entity_id
         where a.action = 'part.moved' and p.work_id = ${quote(work.id)}`,
      ),
    ).toBe("1");

    // A placeholder cover image belonging to this work.
    const png = await sharp({
      create: { width: 64, height: 96, channels: 3, background: { r: 200, g: 120, b: 40 } },
    })
      .png()
      .toBuffer();
    await page.goto("/admin/media");
    const upload = page.getByTestId("media-upload-form");
    await expect(upload.getByRole("button", { name: "Upload" })).toBeEnabled();
    await upload.getByLabel("Belongs to").selectOption({ label: `${work.title} (${work.slug})` });
    await upload
      .getByLabel("Files")
      .setInputFiles({ name: "placeholder-cover.png", mimeType: "image/png", buffer: png });
    await upload.getByRole("button", { name: "Upload" }).click();
    await expect(page.getByTestId("upload-list").locator("li").first()).toHaveAttribute(
      "data-phase",
      "done",
      { timeout: 60_000 },
    );

    // The chapter's part and cover.
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.four}`);
    await openTab(page, "Details");
    const details = page.getByTestId("chapter-details");
    await expect(details.getByRole("button", { name: "Save part and cover" })).toBeEnabled();
    await details.getByLabel("Part").selectOption({ label: "Placeholder part two" });
    await details.getByLabel("Chapter cover").selectOption({ label: "placeholder-cover.png" });
    await details.getByRole("button", { name: "Save part and cover" }).click();
    await expect(details.getByRole("status")).toHaveText("Chapter details saved.");
    const cover = sql(
      `select cover_media_id from public.work_sections where id = ${quote(chapters.four!)}`,
    );
    expect(cover).toMatch(/^[0-9a-f-]{36}$/);
    expect(
      sql(
        `select count(*) from public.audit_log where action = 'section.details_changed' and entity_id = ${quote(chapters.four!)}`,
      ),
    ).toBe("1");
    const variant = sql(
      `select id from public.media where original_id = ${quote(cover)} and role = 'variant' limit 1`,
    );

    // Page order: the draft changes (audited), the published edition does not until republished.
    const before = draft(chapters.four!);
    await openTab(page, "Pages");
    const pageList = page.getByTestId("page-order");
    await expect(page.locator('[data-testid="page-list"][data-ready]')).toBeVisible();
    await pageList.getByRole("button", { name: "Move “Page 1” down" }).click();
    await expect
      .poll(() =>
        draft(chapters.four!)
          .doc.pages.map((p) => p.id)
          .join(","),
      )
      .toBe("p2,p1,p3");
    expect(draft(chapters.four!).version).toBe(before.version + 1);
    expect(
      sql(
        `select count(*) from public.audit_log where action = 'manga.page_moved' and entity_id = ${quote(chapters.four!)}`,
      ),
    ).toBe("1");

    // Publish again (confirming the moved pages if asked); the public work page shows the part.
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.four}`);
    const gate = page.getByTestId("import-confirmation");
    if ((await gate.getAttribute("data-confirmed")) === "no") {
      await expect(
        gate.getByRole("button", { name: "Confirm the imported appearance" }),
      ).toBeEnabled();
      if ((await gate.getByRole("checkbox").count()) > 0) await gate.getByRole("checkbox").check();
      await gate.getByRole("button", { name: "Confirm the imported appearance" }).click();
      await expect(page.getByTestId("import-confirmation")).toHaveAttribute(
        "data-confirmed",
        "yes",
      );
    }
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.four}/preview`);
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);

    // Reading direction (M6-2): the work sets where readers start (audited).
    await page.goto(`/admin/works/${work.id}`);
    await openTab(page, "Details");
    const direction = page.getByTestId("reading-direction");
    await expect(direction.getByRole("button", { name: "Save reading direction" })).toBeEnabled();
    await direction.getByLabel("Reading direction").selectOption("rtl");
    await direction.getByRole("button", { name: "Save reading direction" }).click();
    await expect(direction.getByRole("status")).toHaveText("Reading direction saved.");
    expect(sql(`select reading_direction from public.works where id = ${quote(work.id)}`)).toBe(
      "rtl",
    );
    expect(
      sql(
        `select count(*) from public.audit_log where action = 'work.settings_changed' and entity_id = ${quote(work.id)}`,
      ),
    ).toBe("1");

    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reading = await visitor.newPage();
    await reading.goto(`/en/works/${work.slug}`);
    await expect(reading.getByTestId("part-heading")).toHaveText(["Placeholder part two"]);
    await expect(reading.getByTestId("chapters")).toContainText("नमुना अध्याय four (placeholder)");
    expect((await visitor.request.get(`/media/${variant}`)).status()).toBe(200);
    await reading.goto(`/en/works/${work.slug}/four`);
    await expect(reading.getByTestId("manga-reader").getByTestId("manga-page")).toContainText(
      "Placeholder page 2",
    );
    // The reader starts in the work's direction; a visitor's own choice wins on this device.
    await expect(reading.getByTestId("manga-reader")).toHaveAttribute("data-dir", "rtl");
    await reading.getByTestId("manga-reader").getByLabel("Reading direction").selectOption("ltr");
    await expect(reading.getByTestId("manga-reader")).toHaveAttribute("data-dir", "ltr");
    await reading.reload();
    await expect(reading.getByTestId("manga-reader")).toHaveAttribute("data-dir", "ltr");

    // Unpublishing the chapter also withdraws its cover.
    await page.goto(`/admin/works/${work.id}/chapters/${chapters.four}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Unpublish chapter" }).click();
    await answer(page);
    await expect
      .poll(() =>
        sql(`select status from public.work_sections where id = ${quote(chapters.four!)}`),
      )
      .toBe("draft");
    expect((await visitor.request.get(`/media/${variant}`)).status()).toBe(404);
    await visitor.close();

    // Removing a part keeps its chapters.
    await page.goto(`/admin/works/${work.id}`);
    const remove = page.getByRole("button", { name: "Remove part “Placeholder part two”" });
    await expect(remove).toBeEnabled();
    await remove.click();
    await answer(page);
    await expect.poll(order).toBe("part-one");
    expect(
      sql(
        `select coalesce(part_id::text, 'none') from public.work_sections where id = ${quote(chapters.four!)}`,
      ),
    ).toBe("none");
  });

  test("image and PDF pages: file-name order, reader, publication-aware delivery", async ({
    page,
    browser,
  }) => {
    await addChapter(page, "five");
    const chapterUrl = `/admin/works/${work.id}/chapters/${chapters.five}`;
    await page.goto(chapterUrl);
    const add = page.getByTestId("add-pages");

    // Upload three placeholder images (chosen out of order) and a two-page placeholder PDF.
    const png = (r: number, g: number, b: number) =>
      sharp({ create: { width: 600, height: 900, channels: 3, background: { r, g, b } } })
        .png()
        .toBuffer();
    const upload = add.getByTestId("media-upload-form");
    await expect(upload.getByRole("button", { name: "Upload" })).toBeEnabled();
    await expect(upload.getByLabel("Belongs to")).toHaveValue(work.id);
    await upload.getByLabel("Files").setInputFiles([
      { name: "page-10.png", mimeType: "image/png", buffer: await png(200, 40, 40) },
      { name: "page-2.png", mimeType: "image/png", buffer: await png(40, 200, 40) },
      { name: "page-1.png", mimeType: "image/png", buffer: await png(40, 40, 200) },
      { name: "placeholder.pdf", mimeType: "application/pdf", buffer: buildPdf({ pages: 2 }) },
    ]);
    await upload.getByRole("button", { name: "Upload" }).click();
    await expect(add.getByTestId("upload-list").locator("li[data-phase=done]")).toHaveCount(4, {
      timeout: 120_000,
    });

    // Add the images: ordered by file name, numbers compared as numbers.
    await page.goto(chapterUrl);
    const images = page.getByTestId("add-image-pages");
    await expect(
      images.getByRole("button", { name: "Add the chosen images as pages" }),
    ).toBeEnabled();
    for (const name of ["page-10.png", "page-2.png", "page-1.png"]) {
      await images.getByRole("checkbox", { name, exact: true }).check();
    }
    await images.getByRole("button", { name: "Add the chosen images as pages" }).click();
    await expect(images.getByRole("status")).toHaveText("3 image pages added.");
    const filenames = () =>
      sql(
        `select string_agg(o.filename, ',' order by p.n) from public.work_section_drafts d, jsonb_array_elements(d.manga_doc -> 'pages') with ordinality p(page, n) join public.media v on v.id = (p.page -> 'img' -> 0 ->> 'id')::uuid join public.media o on o.id = v.original_id where d.section_id = ${quote(chapters.five!)}`,
      );
    expect(filenames()).toBe("page-1.png,page-2.png,page-10.png");

    // Add the PDF's two pages, then remove the last one again.
    const pdfForm = page.getByTestId("add-pdf-pages");
    await pdfForm
      .getByLabel("PDF of this work")
      .selectOption({ label: "placeholder.pdf (2 pages)" });
    await pdfForm.getByRole("button", { name: "Add every page of the PDF" }).click();
    await expect(pdfForm.getByRole("status")).toHaveText("2 PDF pages added.");

    // The library knows these files are in use, though the pages name only their prepared copies.
    const library = await page.context().newPage();
    for (const name of ["page-10.png", "placeholder.pdf"]) {
      const id = sql(
        `select id from public.media where filename = ${quote(name)} and work_id = ${quote(work.id)} and role = 'original'`,
      );
      await library.goto(`/admin/media/${id}`);
      await expect(library.getByTestId("media-uses")).toContainText("manga page of a draft");
      await expect(library.getByRole("button", { name: "Delete this file" })).toHaveCount(0);
      await library.goto("/admin/media?show=unused");
      await expect(library.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(library.locator(`a[href="/admin/media/${id}"]`)).toHaveCount(0);
    }
    await library.close();
    expect(draft(chapters.five!).doc.pages.map((p) => p.id)).toEqual([
      "img1",
      "img2",
      "img3",
      "pdf4",
      "pdf5",
    ]);
    await expect(page.locator('[data-testid="page-list"][data-ready]')).toBeVisible();
    await page.getByRole("button", { name: "Remove “Page 5”" }).click();
    await answer(page);
    await expect.poll(() => draft(chapters.five!).doc.pages.length).toBe(4);
    // Only derived files are listed (never an original), built on the server.
    const doc = draft(chapters.five!).doc;
    expect(
      sql(
        `select count(*) from public.media where id = any(array[${doc.media.map(quote).join(",")}]::uuid[]) and role = 'original'`,
      ),
    ).toBe("0");

    // The administrator previews the draft: image pages load, the PDF page is drawn.
    const previewUrl = `${chapterUrl}/preview`;
    await page.goto(previewUrl);
    const reader = page.getByTestId("manga-reader");
    const firstImage = reader.getByTestId("manga-image-page").first();
    await expect(firstImage).toBeVisible();
    await expect
      .poll(() => firstImage.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await reader.getByLabel("Page", { exact: true }).selectOption({ label: "4" });
    await expect(reader.getByTestId("manga-pdf-page")).toHaveAttribute("data-state", "ready", {
      timeout: 30_000,
    });

    // Confirm the pages, publish, and read as a visitor.
    await page.goto(chapterUrl);
    const gate = page.getByTestId("import-confirmation");
    await gate.getByRole("button", { name: "Confirm the imported appearance" }).click();
    await expect(page.getByTestId("import-confirmation")).toHaveAttribute("data-confirmed", "yes");
    await page.goto(previewUrl);
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);

    const pages = doc.pages as unknown as { img?: { id: string }[]; pdf?: string }[];
    const variant = pages[0]!.img![0]!.id;
    const pdfCopy = pages[3]!.pdf!;
    const original = sql(`select original_id from public.media where id = ${quote(variant)}`);
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reading = await visitor.newPage();
    const outside = watchOutside(reading);
    await reading.goto(`/en/works/${work.slug}/five`);
    const publicReader = reading.getByTestId("manga-reader");
    const publicImage = publicReader.getByTestId("manga-image-page").first();
    await expect
      .poll(() => publicImage.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await publicReader.getByLabel("Page", { exact: true }).selectOption({ label: "4" });
    await expect(publicReader.getByTestId("manga-pdf-page")).toHaveAttribute(
      "data-state",
      "ready",
      { timeout: 30_000 },
    );
    // P7-5 Batch C: in the one-page layout the PDF page fits the screen's height (the whole
    // page in view) and sits in the middle; zoom enlarges it from there.
    const view = reading.viewportSize()!;
    const area = (await publicReader.getByTestId("reader-viewport").boundingBox())!;
    const middle = area.x + area.width / 2;
    const pdfBox = (await publicReader.getByTestId("manga-pdf-page").boundingBox())!;
    expect(pdfBox.height).toBeLessThanOrEqual(view.height - 96 + 2);
    await publicReader.getByLabel("Page", { exact: true }).selectOption({ label: "1" });
    await expect
      .poll(() => publicImage.evaluate((img: HTMLImageElement) => img.complete))
      .toBe(true);
    const fitted = (await publicImage.boundingBox())!;
    expect(fitted.height).toBeLessThanOrEqual(view.height - 96 + 2);
    expect(Math.abs(fitted.x + fitted.width / 2 - middle)).toBeLessThanOrEqual(2);
    await publicReader.getByRole("button", { name: "Zoom in" }).click();
    await expect(publicReader).toHaveAttribute("data-zoom", "1.25");
    await expect
      .poll(async () => Math.round((await publicImage.boundingBox())!.width))
      .toBe(Math.round(fitted.width * 1.25));
    // The zoomed page stays in view (centred in the scrolling area).
    const zoomed = (await publicImage.boundingBox())!;
    expect(Math.abs(zoomed.x + zoomed.width / 2 - middle)).toBeLessThanOrEqual(2);
    await publicReader.getByRole("button", { name: /Actual size/ }).click();
    // The same steps down to 50%: the whole image scales and stays centred.
    await publicReader.getByRole("button", { name: "Zoom out" }).click();
    await publicReader.getByRole("button", { name: "Zoom out" }).click();
    await expect(publicReader).toHaveAttribute("data-zoom", "0.5");
    const half = (await publicImage.boundingBox())!;
    expect(Math.abs(half.width - fitted.width * 0.5)).toBeLessThanOrEqual(2);
    expect(Math.abs(half.x + half.width / 2 - middle)).toBeLessThanOrEqual(2);
    await publicReader.getByTestId("zoom-level").click();
    await expect(publicReader).toHaveAttribute("data-zoom", "1");
    // A page turn after the page shows the next page's top with the counter.
    await publicReader.getByTestId("turn-next").click();
    await expect(publicReader.getByTestId("page-counter")).toHaveText("Page 2 of 4");
    const counterBox = (await publicReader.getByTestId("page-counter").boundingBox())!;
    expect(counterBox.y).toBeGreaterThanOrEqual(0);
    expect(counterBox.y).toBeLessThanOrEqual(view.height / 2);
    // The PDF page at 200%: twice the size, drawn at the size shown (sharp).
    await publicReader.getByLabel("Page", { exact: true }).selectOption({ label: "4" });
    const pdfPage = publicReader.getByTestId("manga-pdf-page");
    await expect(pdfPage).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    const pdfAt100 = (await pdfPage.boundingBox())!;
    for (let i = 0; i < 3; i += 1) {
      await publicReader.getByRole("button", { name: "Zoom in" }).click();
    }
    await expect(publicReader).toHaveAttribute("data-zoom", "2");
    await expect
      .poll(async () => Math.round((await pdfPage.boundingBox())!.width))
      .toBe(Math.round(pdfAt100.width * 2));
    await expect
      .poll(() => pdfPage.locator("canvas").evaluate((c: HTMLCanvasElement) => c.width))
      .toBeGreaterThanOrEqual(Math.floor(pdfAt100.width * 2) - 1);
    expect(
      await reading.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await publicReader.getByTestId("zoom-level").click();
    await publicReader.getByLabel("Page", { exact: true }).selectOption({ label: "1" });
    // Two pages (from 64rem): they meet in the middle, whichever way the work reads.
    await publicReader.getByLabel("Layout").selectOption("spread");
    await expect(publicReader).toHaveAttribute("data-mode", "spread");
    const pair = publicReader.getByTestId("manga-image-page");
    await expect(pair).toHaveCount(2);
    const [a, b] = [(await pair.nth(0).boundingBox())!, (await pair.nth(1).boundingBox())!];
    const [left, right] = a.x < b.x ? [a, b] : [b, a];
    expect(right.x - (left.x + left.width)).toBeLessThanOrEqual(10);
    expect(left.height).toBeLessThanOrEqual(view.height - 96 + 2);
    // Scroll keeps the full width.
    await publicReader.getByLabel("Layout").selectOption("vertical");
    const column = (await publicReader.getByTestId("reader-viewport").boundingBox())!;
    const full = (await publicReader.getByTestId("manga-image-page").first().boundingBox())!;
    expect(Math.abs(full.width - column.width)).toBeLessThanOrEqual(2);
    await publicReader.getByLabel("Layout").selectOption("single");
    expect((await visitor.request.get(`/media/${variant}`)).status()).toBe(200);
    expect((await visitor.request.get(`/media/${pdfCopy}`)).status()).toBe(200);
    expect((await visitor.request.get(`/media/${original}`)).status()).toBe(404);
    await outside.verify();
    const scan = await new AxeBuilder({ page: reading })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .include("[data-testid=manga-reader]")
      .analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

    // Phase 7 P7-0 (design-review workflow only): image and PDF pages in the manga reader.
    await captureBaseline(browser, "manga-image-pdf-pages", `/en/works/${work.slug}/five`);

    // Unpublishing revokes the image and PDF files on the next request.
    await page.goto(chapterUrl);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Unpublish chapter" }).click();
    await answer(page);
    await expect
      .poll(() =>
        sql(`select status from public.work_sections where id = ${quote(chapters.five!)}`),
      )
      .toBe("draft");
    expect((await visitor.request.get(`/media/${variant}`)).status()).toBe(404);
    expect((await visitor.request.get(`/media/${pdfCopy}`)).status()).toBe(404);
    expect((await page.request.get(`/media/${variant}`)).status()).toBe(200);
    await visitor.close();

    // History: restore the version with five pages (before the removal) into the draft.
    await page.goto(chapterUrl);
    await openTab(page, "History");
    const history = page.getByTestId("manga-history");
    const before = draft(chapters.five!);
    const row = history.locator("li", { hasText: "· 5 pages" }).first();
    await expect(row.getByRole("button", { name: /^Restore: / })).toBeEnabled();
    await row.getByRole("button", { name: /^Restore: / }).click();
    await answer(page);
    await expect.poll(() => draft(chapters.five!).doc.pages.length).toBe(5);
    const restored = draft(chapters.five!);
    expect(restored.version).toBe(before.version + 1);
    expect(restored.confirmed).not.toBe(restored.version); // confirmation withdrawn
    expect(
      sql(
        `select count(*) from public.work_revisions where section_id = ${quote(chapters.five!)} and reason = 'before_restore'`,
      ),
    ).toBe("1");
  });

  test("export with media files: originals byte-for-byte, SHA-256 checked, tampering refused", async ({
    page,
  }, testInfo) => {
    await page.goto(`/admin/works/${work.id}`);
    await openTab(page, "Details");
    const exporter = page.getByTestId("export-with-media");
    const button = exporter.getByRole("button", { name: "Export with media files (ZIP)" });
    await expect(button).toBeEnabled();
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    await expect(exporter.getByRole("status")).toContainText("each checked against its SHA-256");
    const file = testInfo.outputPath("export.zip");
    await download.saveAs(file);
    const read = (name: string) =>
      execFileSync("unzip", ["-p", file, name], { maxBuffer: 1 << 28 });

    const manifest = JSON.parse(read("manifest.json").toString("utf8")) as {
      mediaIncluded: boolean;
      chapters: { slug: string; folder: string }[];
      media: { id: string; role: string; path: string; sha256: string; bytes: number }[];
    };
    expect(manifest.mediaIncluded).toBe(true);
    // Every original and imported page file of the work, each byte-identical to the stored one.
    const expected = sql(
      `select string_agg(id::text, ',' order by id) from public.media where work_id = ${quote(work.id)} and role in ('original', 'page_tree')`,
    ).split(",");
    expect(manifest.media.map((m) => m.id).sort()).toEqual([...expected].sort());
    for (const media of manifest.media) {
      const bytes = read(media.path);
      const sha = createHash("sha256").update(bytes).digest("hex");
      expect(sha).toBe(media.sha256);
      expect(sql(`select sha256 from public.media where id = ${quote(media.id)}`)).toBe(sha);
    }
    expect(manifest.media.some((m) => m.role === "original" && m.path.endsWith(".pdf"))).toBe(true);
    const five = manifest.chapters.find((chapter) => chapter.slug === "five")!;
    expect(JSON.parse(read(`${five.folder}/draft-pages.json`).toString("utf8")).type).toBe("manga");

    // A file that does not match its SHA-256 stops the export; no archive is offered.
    const original = manifest.media.find((m) => m.role === "original")!;
    await page.route(`**/admin/media/${original.id}/original`, (route) =>
      route.fulfill({ status: 200, contentType: "application/octet-stream", body: "altered" }),
    );
    let downloads = 0;
    page.on("download", () => (downloads += 1));
    await button.click();
    await expect(exporter.getByRole("alert")).toContainText("does not match its recorded SHA-256");
    expect(downloads).toBe(0);
  });

  test("the import screen and the dry run are accessible (axe, WCAG 2.2 AA)", async ({ page }) => {
    for (const path of [
      `/admin/works/${work.id}/chapters/${chapters.one}`,
      "/admin/media/manga-check",
    ]) {
      await page.goto(path);
      await expect(page.getByTestId("manga-importer")).toBeVisible();
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        // The author's own artwork and colours are not the site's interface.
        .exclude("[data-testid=original-frame]")
        .exclude("[data-testid=manga-page]")
        .analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.length}`),
        path,
      ).toEqual([]);
    }
  });
});
