import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { describeMeasure, fontLimitKb, measure, V1_LIMITS } from "../e2e/support/performance";
import sharp from "sharp";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  animatedWebp,
  buildPdf,
  hostilePdfs,
  jpegWithMetadata,
  lineArtPng,
  photoLike,
  pngBomb,
} from "../tests/support/media-fixtures";
import {
  accessTokenFromCookies,
  answer,
  createWork,
  env,
  openTab,
  passwordToken,
  publishableKey,
  quote,
  signInWithCode,
  sql,
  supabaseUrl,
} from "./support";
import { captureBaseline } from "./design-baseline";

/**
 * Phase 3 M5 checkpoint 2 against the LOCAL stack: the upload pipeline (validation, derived
 * files, metadata removal, clean-up, budget, concurrency), the media routes (publication-aware
 * serving, revalidation, ranges, original downloads) and direct Storage access with the
 * publishable key (review 9.5). FABRICATED files only (tests/support/media-fixtures.ts) and a
 * placeholder work. Never run against a hosted project.
 */

const run = Date.now();
const work = { slug: `e2e-media-${run}`, title: "नमुना मिडिया (placeholder media work)", id: "" };
const STORAGE = "test-results/e2e-auth-media-session.json";
const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;

test.describe.configure({ mode: "serial" });

/** Shared between the serial tests. */
const state = {
  photo: { id: "", sha256: "", variants: [] as { id: string; width: number; path: string }[] },
  pdf: { id: "", copyId: "", bytes: Buffer.alloc(0) as Buffer },
  etag: "",
};

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/* ── Helpers ───────────────────────────────────────────────────────────────────────────── */

type Upload = { name: string; mimeType: string; buffer: Buffer };

/** Uploads files through the media panel and returns each file's final outcome. */
async function upload(page: Page, files: Upload[], withWork = true) {
  await page.goto("/admin/media");
  const form = page.getByTestId("media-upload-form");
  await expect(form.getByRole("button", { name: "Upload" })).toBeEnabled();
  await form
    .getByLabel("Belongs to")
    .selectOption(
      withWork ? { label: `${work.title} (${work.slug})` } : { label: "Shared image (no work)" },
    );
  await form.getByLabel("Files").setInputFiles(files);
  await form.getByRole("button", { name: "Upload" }).click();
  const rows = page.getByTestId("upload-list").locator("li");
  await expect(rows).toHaveCount(files.length, { timeout: 30_000 });
  const outcomes: { name: string; phase: string; message: string }[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const row = rows.nth(i);
    await expect(row).toHaveAttribute("data-phase", /^(done|failed)$/, { timeout: 120_000 });
    outcomes.push({
      name: (await row.locator("p").first().textContent()) ?? "",
      phase: (await row.getAttribute("data-phase")) ?? "",
      message: (await row.locator("[role=status],[role=alert]").textContent()) ?? "",
    });
  }
  return outcomes.reverse(); // rows are listed newest first
}

const originalByName = (filename: string) =>
  sql(
    `select id from public.media where filename = ${quote(filename)} and role = 'original' order by created_at desc limit 1`,
  );

function derivedRows(originalId: string) {
  const out = sql(
    `select id || '|' || mime || '|' || bytes || '|' || coalesce(width, 0) || '|' || private_path from public.media where original_id = ${quote(originalId)} order by width nulls first`,
  );
  return out
    ? out.split("\n").map((line) => {
        const [id, mime, bytes, width, path] = line.split("|");
        return { id: id!, mime: mime!, bytes: Number(bytes), width: Number(width), path: path! };
      })
    : [];
}

function objectMeta(path: string) {
  const out = sql(
    `select coalesce(metadata->>'cacheControl', '') || '|' || coalesce(metadata->>'mimetype', '') || '|' || coalesce(metadata->>'size', '') from storage.objects where bucket_id = 'media-private' and name = ${quote(path)}`,
  );
  if (!out) return null;
  const [cacheControl, mimetype, size] = out.split("|");
  return { cacheControl, mimetype, size: Number(size) };
}

const counts = () =>
  sql(
    "select (select count(*) from public.media) || '/' || (select count(*) from storage.objects where bucket_id = 'media-private')",
  );

/** A request with no cookies at all: what any visitor gets. */
async function anonymous(path: string, headers: Record<string, string> = {}) {
  const started = performance.now();
  const response = await fetch(`${BASE}${path}`, { headers, redirect: "manual" });
  const firstByte = performance.now() - started;
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, body, ms: firstByte };
}

/** Direct Storage API request (not through the app), as a visitor or with a user's token. */
async function storageGet(
  path: string,
  token: string | null = null,
  headers: Record<string, string> = {},
) {
  const started = performance.now();
  const response = await fetch(
    `${supabaseUrl()}/storage/v1/object/authenticated/media-private/${path}`,
    {
      headers: {
        apikey: publishableKey(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    },
  );
  const firstByte = performance.now() - started;
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, body, ms: firstByte };
}

async function setPublished(page: Page, published: boolean) {
  if (published) {
    await page.goto(`/admin/works/${work.id}/preview`);
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);
  } else {
    await page.goto(`/admin/works/${work.id}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Unpublish" }).click();
    await answer(page);
    await expect
      .poll(() => sql(`select status from public.works where id = ${quote(work.id)}`))
      .toBe("draft");
  }
}

/** Uses a file of the library as the published work's cover or PDF, on the file's own page. */
async function attach(page: Page, id: string, label: string) {
  await page.goto(`/admin/media/${id}`);
  await page.getByRole("button", { name: label, exact: true }).click();
  expect(await answer(page)).toContain("readers will see the change at once");
  await expect(page.getByRole("status").filter({ hasText: /(Cover|PDF) set\./ })).toBeVisible();
}

function record(testInfo: TestInfo, name: string, value: unknown) {
  void testInfo.attach(name, {
    body: JSON.stringify(value, null, 2),
    contentType: "application/json",
  });
  process.stdout.write(`[measure] ${name}: ${JSON.stringify(value)}
`);
}

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test("set up: a published placeholder work", async ({ page, context }) => {
  await signInWithCode(page);
  await page.goto("/admin/works/new");
  work.id = await createWork(page, { ...work, kind: "poem", lang: "ne" });
  await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
  await page.locator(".literary-editor-content:visible").click();
  await page.keyboard.type("नमुना पङ्क्ति (placeholder line)");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=save-status]:visible")).toHaveText(/^Saved at /);
  await setPublished(page, true);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });

  test("an image: original kept byte for byte, WebP copies without metadata, stored no-cache", async ({
    page,
  }, testInfo) => {
    const photo = await jpegWithMetadata(1200, 600); // sideways, EXIF GPS, XMP, P3 profile
    const [outcome] = await upload(page, [
      { name: "placeholder-photo.jpg", mimeType: "image/jpeg", buffer: photo },
    ]);
    expect(outcome!.phase, outcome!.message).toBe("done");
    expect(outcome!.message).toMatch(/^Saved: 2 image sizes \(.+\) in [\d.]+ s\.$/);
    record(testInfo, "processing: 1200×600 JPEG with metadata", outcome!.message);

    const id = originalByName("placeholder-photo.jpg");
    const original = sql(
      `select role || '|' || mime || '|' || width || 'x' || height || '|' || sha256 || '|' || private_path || '|' || coalesce(work_id::text, '') from public.media where id = ${quote(id)}`,
    );
    expect(original).toBe(
      `original|image/jpeg|600x1200|${sha256(photo)}|originals/${id}.jpg|${work.id}`,
    );
    const variants = derivedRows(id);
    expect(variants.map((v) => [v.mime, v.width])).toEqual([
      ["image/webp", 480],
      ["image/webp", 600],
    ]);
    for (const v of variants) expect(v.path).toBe(`derived/${v.id}.webp`);
    state.photo = { id, sha256: sha256(photo), variants };

    // Every stored object: the type that was checked, and no-cache (N1).
    expect(objectMeta(`originals/${id}.jpg`)).toEqual({
      cacheControl: "no-cache",
      mimetype: "image/jpeg",
      size: photo.length,
    });
    for (const v of variants) {
      expect(objectMeta(v.path)).toEqual({
        cacheControl: "no-cache",
        mimetype: "image/webp",
        size: v.bytes,
      });
    }

    // The administrator previews a derived copy (not yet public): upright, no metadata at all.
    const preview = await page.request.get(`/media/${variants[1]!.id}`);
    expect(preview.status()).toBe(200);
    const bytes = await preview.body();
    const meta = await sharp(bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 600, 1200]);
    expect([meta.exif, meta.icc, meta.xmp, meta.iptc, meta.orientation]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(bytes.includes(Buffer.from("PLACEHOLDER"))).toBe(false);

    // Not used by anything public yet: nobody else gets it, and originals are never served.
    expect((await anonymous(`/media/${variants[0]!.id}`)).status).toBe(404);
    expect((await anonymous(`/media/${id}`)).status).toBe(404);
    expect((await page.request.get(`/media/${id}`)).status()).toBe(404);
    expect((await storageGet(variants[0]!.path)).status).not.toBe(200);
    expect((await storageGet(`originals/${id}.jpg`)).status).not.toBe(200);
  });

  test("misleading, damaged, oversized and active files are refused and leave nothing behind", async ({
    page,
  }) => {
    const before = counts();
    const jpeg = await photoLike(600, 400, "jpeg");
    const outcomes = await upload(page, [
      {
        name: "html-as-photo.png",
        mimeType: "image/png",
        buffer: Buffer.from("<!DOCTYPE html><html><script>alert(1)</script></html>"),
      },
      { name: "png-named.jpg", mimeType: "image/jpeg", buffer: await photoLike(64, 64, "png") },
      {
        name: "truncated.jpg",
        mimeType: "image/jpeg",
        buffer: jpeg.subarray(0, Math.floor(jpeg.length * 0.6)),
      },
      { name: "bomb.png", mimeType: "image/png", buffer: pngBomb() },
      { name: "animated.webp", mimeType: "image/webp", buffer: await animatedWebp() },
      {
        name: "script.pdf",
        mimeType: "application/pdf",
        buffer: hostilePdfs.openActionJavaScript(),
      },
      { name: "attachment.pdf", mimeType: "application/pdf", buffer: hostilePdfs.embeddedFile() },
      { name: "protected.pdf", mimeType: "application/pdf", buffer: hostilePdfs.encrypted() },
      { name: "cut.pdf", mimeType: "application/pdf", buffer: hostilePdfs.truncated() },
      {
        name: "too-big.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.concat([jpeg, Buffer.alloc(15 * 1024 * 1024)]),
      },
      {
        name: "drawing.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      },
    ]);
    const message = (name: string) => outcomes.find((o) => o.name.startsWith(name))!;
    for (const outcome of outcomes) expect(outcome.phase, outcome.name).toBe("failed");
    expect(message("html-as-photo.png").message).toMatch(/Only JPEG.*It looks like HTML\./);
    expect(message("png-named.jpg").message).toMatch(/contents \(PNG\) do not match/);
    expect(message("truncated.jpg").message).toMatch(/damaged or cut short/);
    expect(message("bomb.png").message).toMatch(/6000 × 6000 pixels\. The limit is 30 megapixels/);
    expect(message("animated.webp").message).toMatch(/Animated/);
    expect(message("script.pdf").message).toMatch(/JavaScript/);
    expect(message("attachment.pdf").message).toMatch(/attached files/);
    expect(message("protected.pdf").message).toMatch(/encrypted or password-protected/);
    expect(message("cut.pdf").message).toMatch(/could not be read completely/);
    expect(message("too-big.jpg").message).toMatch(/The limit is 15\.0 MB/);
    expect(message("drawing.svg").message).toMatch(/Only JPEG/);

    // No media row and no stored object remains from any of them.
    expect(counts()).toBe(before);
    await page.goto("/admin/media");
    await expect(page.getByTestId("orphans")).toContainText("None.");
  });

  test("a PDF: checked, and the served copy is the original byte for byte", async ({ page }) => {
    const pdf = buildPdf({ pages: 12 });
    const [outcome] = await upload(page, [
      { name: "placeholder.pdf", mimeType: "application/pdf", buffer: pdf },
    ]);
    expect(outcome!.phase, outcome!.message).toBe("done");
    expect(outcome!.message).toMatch(/^Saved: PDF with 12 pages in [\d.]+ s\.$/);
    const id = originalByName("placeholder.pdf");
    const [copy] = derivedRows(id);
    expect(copy).toMatchObject({ mime: "application/pdf", bytes: pdf.length });
    expect(sql(`select sha256 from public.media where id = ${quote(copy!.id)}`)).toBe(sha256(pdf));
    expect(sql(`select pages from public.media where id = ${quote(id)}`)).toBe("12");
    expect(objectMeta(copy!.path)).toEqual({
      cacheControl: "no-cache",
      mimetype: "application/pdf",
      size: pdf.length,
    });
    state.pdf = { id, copyId: copy!.id, bytes: pdf };
  });

  test("a shared image (no work) and a PDF without a work", async ({ page }) => {
    const [shared] = await upload(
      page,
      [{ name: "shared-art.png", mimeType: "image/png", buffer: await lineArtPng(1000, 1400) }],
      false,
    );
    expect(shared!.phase, shared!.message).toBe("done");
    expect(
      sql(
        `select work_id is null from public.media where id = ${quote(originalByName("shared-art.png"))}`,
      ),
    ).toBe("t");
    const [pdf] = await upload(
      page,
      [{ name: "no-work.pdf", mimeType: "application/pdf", buffer: buildPdf() }],
      false,
    );
    expect(pdf!.phase).toBe("failed");
    expect(pdf!.message).toMatch(/A PDF belongs to a work/);
  });

  test("two uploads at the same time both complete", async ({ page, context }, testInfo) => {
    const second = await context.newPage();
    const started = Date.now();
    const [a, b] = await Promise.all([
      upload(page, [
        { name: "together-a.png", mimeType: "image/png", buffer: await lineArtPng(2400, 3400) },
      ]),
      upload(second, [
        { name: "together-b.jpg", mimeType: "image/jpeg", buffer: await photoLike(4000, 3000) },
      ]),
    ]);
    expect(a[0]!.phase, a[0]!.message).toBe("done");
    expect(b[0]!.phase, b[0]!.message).toBe("done");
    record(testInfo, "processing: two concurrent uploads", {
      lineArt2400x3400: a[0]!.message,
      photo4000x3000: b[0]!.message,
      wallClockMs: Date.now() - started,
    });
    for (const name of ["together-a.png", "together-b.jpg"]) {
      expect(derivedRows(originalByName(name)).length).toBe(3);
    }
    await second.close();
  });

  test("the storage budget is enforced before upload and again before saving", async ({ page }) => {
    // Fabricated usage: one object row in the avatars bucket that claims 2 GB.
    const fake = `quota-${run}/avatar.jpg`;
    const addFake = () =>
      sql(
        `insert into storage.objects (bucket_id, name, metadata) values ('avatars', ${quote(fake)}, '{"size": 2000000000, "mimetype": "image/jpeg"}')`,
      );
    const removeFake = () =>
      sql(
        `begin; set local storage.allow_delete_query = 'true'; delete from storage.objects where bucket_id = 'avatars' and name = ${quote(fake)}; commit;`,
      );
    const before = counts();
    try {
      addFake();
      const [early] = await upload(page, [
        {
          name: "over-budget.png",
          mimeType: "image/png",
          buffer: await photoLike(300, 200, "png"),
        },
      ]);
      expect(early!.phase).toBe("failed");
      expect(early!.message).toMatch(/^Not enough storage left/);
      removeFake();

      // The budget fills up while the file is on its way: the second check refuses and cleans up.
      await page.route(/\/storage\/v1\/object\/media-private\/originals\//, async (route) => {
        addFake();
        await route.continue();
      });
      const [late] = await upload(page, [
        {
          name: "over-budget-late.png",
          mimeType: "image/png",
          buffer: await photoLike(300, 200, "png"),
        },
      ]);
      await page.unrouteAll();
      expect(late!.phase).toBe("failed");
      expect(late!.message).toMatch(/^Not enough storage left/);
    } finally {
      removeFake();
    }
    expect(counts()).toBe(before);
  });

  test("a failed write removes every file of the upload (fault injection, local stack only)", async ({
    page,
  }) => {
    const before = counts();
    try {
      // 1. The media rows cannot be written: the derived files and the original are removed.
      sql(`create function public.e2e_fault() returns trigger language plpgsql as $$
             begin raise exception 'e2e fault injection'; end $$;
           create trigger e2e_fault before insert on public.media
             for each row when (new.filename = 'fault-insert.png') execute function public.e2e_fault();`);
      const [insert] = await upload(page, [
        {
          name: "fault-insert.png",
          mimeType: "image/png",
          buffer: await photoLike(900, 600, "png"),
        },
      ]);
      expect(insert!.phase).toBe("failed");
      expect(insert!.message).toMatch(/could not be recorded\. Nothing was saved/);
      expect(counts()).toBe(before);
    } finally {
      sql(`drop trigger if exists e2e_fault on public.media;
           drop function if exists public.e2e_fault();`);
    }
    const mimeTypes = sql(
      "select allowed_mime_types::text from storage.buckets where id = 'media-private'",
    );
    try {
      // 2. A derived file cannot be stored (WebP briefly not accepted by the local bucket): the
      //    original is removed.
      sql(`update storage.buckets set allowed_mime_types = array_remove(allowed_mime_types, 'image/webp')
           where id = 'media-private'`);
      const [store] = await upload(page, [
        {
          name: "fault-store.png",
          mimeType: "image/png",
          buffer: await photoLike(900, 600, "png"),
        },
      ]);
      expect(store!.phase).toBe("failed");
      expect(store!.message).toMatch(/derived files could not be saved/);
      expect(counts()).toBe(before);
    } finally {
      sql(
        `update storage.buckets set allowed_mime_types = ${quote(mimeTypes)}::text[] where id = 'media-private'`,
      );
    }
    expect(
      sql("select allowed_mime_types::text from storage.buckets where id = 'media-private'"),
    ).toBe(mimeTypes);
    await page.goto("/admin/media");
    await expect(page.getByTestId("orphans")).toContainText("None.");
  });

  test("requests to the app never carry the file (function request-body limit)", async ({
    page,
  }, testInfo) => {
    // Random noise does not compress: a valid JPEG well over Vercel's 4.5 MB body limit.
    const width = 2600;
    const height = 2000;
    const noise = await sharp(randomBytes(width * height * 3), {
      raw: { width, height, channels: 3 },
    })
      .jpeg({ quality: 100 })
      .toBuffer();
    expect(noise.length).toBeGreaterThan(4.5 * 1024 * 1024);
    const appBodies: number[] = [];
    const storageUploads: string[] = [];
    page.on("request", (request) => {
      // Playwright cannot see an XHR body sent as a File, so the Storage upload is proven by
      // the stored object below; app requests carry only small JSON or form bodies.
      if (request.url().startsWith(BASE)) appBodies.push(request.postDataBuffer()?.length ?? 0);
      else if (request.url().includes("/storage/v1/object/media-private/originals/"))
        storageUploads.push(request.method());
    });
    const [outcome] = await upload(page, [
      { name: "large-noise.jpg", mimeType: "image/jpeg", buffer: noise },
    ]);
    expect(outcome!.phase, outcome!.message).toBe("done");
    expect(Math.max(...appBodies)).toBeLessThan(64 * 1024);
    expect(storageUploads).toEqual(["POST"]);
    const stored = `originals/${originalByName("large-noise.jpg")}.jpg`;
    expect(objectMeta(stored)?.size).toBe(noise.length);
    record(testInfo, "deployment: request bodies", {
      fileBytes: noise.length,
      largestAppRequestBytes: Math.max(...appBodies),
      storedOriginalBytes: objectMeta(stored)?.size,
      directStorageUploads: storageUploads.length,
      processing: outcome!.message,
    });
  });

  test("published media: private no-cache, ETag, re-checked before 304, gone at once after unpublishing", async ({
    page,
  }, testInfo) => {
    await attach(page, state.photo.id, `Use as cover of ${work.slug}: placeholder-photo.jpg`);
    const variant = state.photo.variants[0]!;

    const first = await anonymous(`/media/${variant.id}`);
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("image/webp");
    expect(first.headers.get("cache-control")).toBe("private, no-cache");
    expect(first.headers.get("x-content-type-options")).toBe("nosniff");
    expect(first.headers.get("content-security-policy")).toContain("sandbox");
    expect(first.headers.get("content-disposition")).toMatch(
      /^inline; filename="[0-9a-f-]{36}\.webp"/,
    );
    expect(first.headers.get("set-cookie")).toBeNull();
    const etag = first.headers.get("etag");
    expect(etag).toMatch(/^(W\/)?"[^"]+"$/);
    expect(sha256(first.body)).toBe(
      sql(`select sha256 from public.media where id = ${quote(variant.id)}`),
    );
    state.etag = etag!;

    const again = await anonymous(`/media/${variant.id}`, { "If-None-Match": etag! });
    expect(again.status).toBe(304);
    expect(again.body.length).toBe(0);

    // Direct Storage API with the publishable key: the same decision as the route (9.5.8),
    // and the headers Storage really sends (N1, N2: measured, not assumed).
    const direct = await storageGet(variant.path);
    expect(direct.status).toBe(200);
    const reader = await passwordToken(env("E2E_READER_EMAIL"), env("E2E_READER_PASSWORD"));
    expect((await storageGet(variant.path, reader)).status).toBe(200);
    expect((await storageGet(`originals/${state.photo.id}.jpg`)).status).not.toBe(200);
    expect((await storageGet(`originals/${state.photo.id}.jpg`, reader)).status).not.toBe(200);
    record(testInfo, "storage: direct download response headers", {
      status: direct.status,
      "cache-control": direct.headers.get("cache-control"),
      "content-type": direct.headers.get("content-type"),
      etag: direct.headers.get("etag"),
      "x-content-type-options": direct.headers.get("x-content-type-options"),
      "content-disposition": direct.headers.get("content-disposition"),
      "accept-ranges": direct.headers.get("accept-ranges"),
    });
    expect(direct.headers.get("cache-control")).toBe("no-cache");

    // Performance (owner instruction): the route versus direct Storage, same file.
    const timings = { route: [] as number[], storage: [] as number[] };
    for (let i = 0; i < 5; i += 1) {
      timings.route.push(Math.round((await anonymous(`/media/${variant.id}`)).ms));
      timings.storage.push(Math.round((await storageGet(variant.path)).ms));
    }
    const listStarted = performance.now();
    const listed = await fetch(`${supabaseUrl()}/storage/v1/object/list/media-private`, {
      method: "POST",
      headers: { apikey: publishableKey(), "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: "derived/", limit: 1000 }),
    });
    const visible = (await listed.json()) as unknown[];
    record(testInfo, "performance: image first byte (ms), 5 requests each", {
      bytes: first.body.length,
      ...timings,
      anonListOfDerivedFolder: {
        ms: Math.round(performance.now() - listStarted),
        objectsInBucket: Number(
          sql("select count(*) from storage.objects where bucket_id = 'media-private'"),
        ),
        visibleToVisitor: visible.length,
      },
    });

    // Unpublished: the next request — conditional or not — is refused, never 304.
    await setPublished(page, false);
    expect((await anonymous(`/media/${variant.id}`, { "If-None-Match": etag! })).status).toBe(404);
    expect((await anonymous(`/media/${variant.id}`)).status).toBe(404);
    expect((await storageGet(variant.path)).status).not.toBe(200);
    expect((await storageGet(variant.path, reader)).status).not.toBe(200);
    // The administrator still sees it (preview).
    expect((await page.request.get(`/media/${variant.id}`)).status()).toBe(200);

    await setPublished(page, true);
    expect((await anonymous(`/media/${variant.id}`)).status).toBe(200);
  });

  test("PDF ranges: 206 with Content-Range, 416 past the end, re-checked after unpublishing", async ({
    page,
  }, testInfo) => {
    await attach(page, state.pdf.id, `Use as the PDF of ${work.slug}: placeholder.pdf`);
    const { copyId, bytes } = state.pdf;
    const size = bytes.length;

    const part = await anonymous(`/media/${copyId}`, { Range: "bytes=0-99" });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 0-99/${size}`);
    expect(part.headers.get("accept-ranges")).toBe("bytes");
    expect(part.headers.get("content-type")).toBe("application/pdf");
    expect(part.headers.get("content-security-policy")).not.toContain("sandbox");
    expect(part.body.equals(bytes.subarray(0, 100))).toBe(true);

    const tail = await anonymous(`/media/${copyId}`, { Range: "bytes=-50" });
    expect(tail.status).toBe(206);
    expect(tail.body.equals(bytes.subarray(size - 50))).toBe(true);

    const beyond = await anonymous(`/media/${copyId}`, { Range: `bytes=${size}-` });
    expect(beyond.status).toBe(416);
    expect(beyond.headers.get("content-range")).toBe(`bytes */${size}`);

    const several = await anonymous(`/media/${copyId}`, { Range: "bytes=0-1,5-6" });
    expect(several.status).toBe(200);
    expect(several.body.equals(bytes)).toBe(true);

    const timings: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      timings.push(
        Math.round((await anonymous(`/media/${copyId}`, { Range: "bytes=0-65535" })).ms),
      );
    }
    record(testInfo, "performance: PDF 64 KB range, first byte (ms)", timings);

    await setPublished(page, false);
    expect((await anonymous(`/media/${copyId}`, { Range: "bytes=0-99" })).status).toBe(404);
    expect((await anonymous(`/media/${copyId}`, { Range: `bytes=${size}-` })).status).toBe(404);
    await setPublished(page, true);
  });

  test("the public work page shows the cover and reads the PDF (Phase 4 R4)", async ({
    browser,
  }) => {
    // Set by the two tests above: the cover (placeholder-photo.jpg) and the PDF.
    const visitorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await visitorContext.newPage();
    await visitor.goto(`/en/works/${work.slug}`);

    const cover = visitor.getByTestId("work-cover").locator("img");
    await expect(cover).toBeVisible();
    const src = (await cover.getAttribute("src"))!;
    expect(state.photo.variants.map((variant) => `/media/${variant.id}`)).toContain(src);
    await expect
      .poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBeGreaterThan(0);

    // pdf.js (loaded on demand) draws the first page of the served copy.
    const firstPage = visitor.getByTestId("pdf-reader").getByTestId("manga-pdf-page").first();
    await expect(firstPage).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
    // Downloads are off unless the work allows them (pdf_download_allowed, default false).
    await expect(visitor.getByTestId("pdf-download")).toHaveCount(0);

    // P7-5 Batch C: the reader is named as a PDF reader; the cover is a thumbnail, so the
    // reader starts on the first screen of a phone; the page fits the screen's height.
    await expect(visitor.getByRole("region", { name: "PDF reader" })).toBeVisible();
    expect((await cover.boundingBox())!.width).toBeLessThanOrEqual(128 + 1);
    const desktopPage = (await firstPage.boundingBox())!;
    expect(desktopPage.height).toBeLessThanOrEqual(visitor.viewportSize()!.height - 96 + 2);
    await visitor.setViewportSize({ width: 390, height: 844 });
    await visitor.reload();
    expect((await cover.boundingBox())!.width).toBeLessThanOrEqual(96 + 1);
    const toolbar = visitor.getByTestId("pdf-reader").getByTestId("reader-toolbar");
    await expect(toolbar).toBeVisible();
    expect((await toolbar.boundingBox())!.y).toBeLessThan(844);
    await visitor.setViewportSize({ width: 1280, height: 720 });
    // An unusually tall cover stays a thumbnail: the compact cover is at most 12rem tall with both
    // sizes automatic (so any shape keeps its proportions, nothing cropped), and the real cover
    // shows at its own proportions.
    const fit = await cover.evaluate((img: HTMLImageElement) => {
      const style = getComputedStyle(img);
      const box = img.getBoundingClientRect();
      return {
        maxHeight: style.maxHeight,
        objectFit: style.objectFit,
        shown: box.width / box.height,
        natural: img.naturalWidth / img.naturalHeight,
        height: box.height,
      };
    });
    expect(fit.maxHeight).toBe("192px");
    expect(fit.objectFit).toBe("fill");
    expect(fit.height).toBeLessThanOrEqual(192 + 1);
    expect(fit.shown).toBeCloseTo(fit.natural, 1);
    // The same with a picture four times as tall as it is wide (fabricated here, in place of the
    // cover's file): whole, in proportion, and the reader still starts on a phone's first screen.
    await visitor.route(/\/media\/[0-9a-f-]{36}$/, (route) =>
      route.request().resourceType() === "image"
        ? route.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="1200" viewBox="0 0 300 1200"><rect width="300" height="1200" fill="#7a6a55"/><text x="20" y="600" font-size="40">PLACEHOLDER</text></svg>',
          })
        : route.fallback(),
    );
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1280, height: 720 },
    ]) {
      await visitor.setViewportSize(viewport);
      await visitor.reload();
      await expect
        .poll(() =>
          cover.evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalHeight / img.naturalWidth,
          ),
        )
        .toBe(4);
      const tall = (await cover.boundingBox())!;
      expect(tall.height).toBeLessThanOrEqual(192 + 1);
      // The picture itself, inside the thumbnail's border.
      const border = await cover.evaluate(
        (img) => 2 * parseFloat(getComputedStyle(img).borderTopWidth),
      );
      expect((tall.height - border) / (tall.width - border)).toBeCloseTo(4, 1);
      await expect(toolbar).toBeVisible();
      expect((await toolbar.boundingBox())!.y).toBeLessThan(viewport.height);
    }
    await visitor.unroute(/\/media\/[0-9a-f-]{36}$/);
    await visitor.reload();

    // Neither original is ever named in the page.
    const html = await visitor.content();
    expect(html).not.toContain(state.photo.id);
    expect(html).not.toContain(state.pdf.id);

    // Accessible (WCAG 2.2 AA) in both locales, and it reflows at 320 px (WCAG 1.4.10).
    for (const locale of ["en", "ne"]) {
      await visitor.goto(`/${locale}/works/${work.slug}`);
      await expect(firstPage).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
      const results = await new AxeBuilder({ page: visitor })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations.map((v) => `${locale} ${v.id}: ${v.nodes.length}`)).toEqual([]);
    }
    await visitor.setViewportSize({ width: 320, height: 640 });
    await visitor.reload();
    await expect(firstPage).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
    expect(
      await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    // Performance: a media-heavy page within the V1 limits for LCP, CLS and fonts.
    const measureContext = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: { width: 412, height: 823 },
    });
    const result = await measure(await measureContext.newPage(), `/en/works/${work.slug}`);
    await measureContext.close();
    process.stdout.write(`${describeMeasure(`/en/works/${work.slug} (cover + PDF)`, result)}
`);
    expect(result.cls, "CLS").toBeLessThanOrEqual(V1_LIMITS.cls);
    expect(result.lcpMs, "LCP").toBeLessThanOrEqual(V1_LIMITS.lcpMs);
    expect(result.fontKb, "fonts").toBeLessThanOrEqual(fontLimitKb(`/en/works/${work.slug}`));
    // Phase 7 P7-0 (design-review workflow only): a work with a cover and the PDF reader.
    await captureBaseline(browser, "pdf-work", `/en/works/${work.slug}`);
    // JS is reported, not asserted, here: the viewer fetches pdf.js on demand to show the PDF,
    // which is this page's content. Text pages assert that none of it loads (publishing.spec).
    await visitorContext.close();
  });

  test("cards show the cover through the media route only, and lose it when unpublished (P7-4)", async ({
    page,
    browser,
  }) => {
    // The cover set above, on the Recently published tiles (all forms, and the work's form).
    const forms: Record<string, string> = {
      poem: "poetry",
      story: "stories",
      manga: "manga",
      illustrated: "manga",
    };
    const form =
      forms[sql(`select kind from public.works where id = ${quote(work.id)}`)] ?? "writings";
    const served = state.photo.variants.map((variant) => `/media/${variant.id}`);
    const visitorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await visitorContext.newPage();
    const tile = visitor
      .getByTestId("work-tile")
      .filter({ has: visitor.locator(`a[href$="/works/${work.slug}"]`) });
    for (const path of ["/en/latest", `/ne/latest?show=${form}`]) {
      await visitor.goto(path);
      const img = tile.locator("img");
      await expect(img).toHaveCount(1);
      expect(served).toContain(await img.getAttribute("src"));
      for (const candidate of (await img.getAttribute("srcset"))!.split(", ")) {
        expect(served).toContain(candidate.split(" ")[0]);
      }
      await img.scrollIntoViewIfNeeded(); // tiles load their covers lazily
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
        .toBeGreaterThan(0);
      // The original is never named, on any page that lists the work.
      expect(await visitor.content()).not.toContain(state.photo.id);
    }
    expect((await anonymous(`/media/${state.photo.id}`)).status).toBe(404);

    // Unpublished: the card is gone at once and every copy it showed is refused.
    await setPublished(page, false);
    await visitor.goto("/en/latest");
    await expect(visitor.getByTestId("latest")).toBeVisible();
    await expect(tile).toHaveCount(0);
    for (const src of served) expect((await anonymous(src)).status, src).toBe(404);
    await setPublished(page, true);
    await visitor.goto("/en/latest");
    await expect(tile.locator("img")).toHaveCount(1);
    await visitorContext.close();
  });

  test("PDF downloads (FR-11): off by default, enforced by the media route, audited", async ({
    page,
    browser,
  }) => {
    // Dialogs (the "published work" confirmation) are accepted by the beforeEach handler.
    const { copyId, bytes } = state.pdf;
    const asDownload = (workId: string, id = copyId) =>
      anonymous(`/media/${id}?download=${workId}`);

    // Off: the delivery boundary refuses a download, whatever the page shows.
    expect((await asDownload(work.id)).status).toBe(404);
    // The inline copy for the reader's own viewer is unchanged.
    expect((await anonymous(`/media/${copyId}`)).headers.get("content-disposition")).toMatch(
      /^inline;/,
    );

    await page.goto(`/admin/media/${state.pdf.id}`);
    await expect(page.getByTestId("pdf-download-state")).toHaveText(
      "Readers cannot download this PDF.",
    );
    await page.getByRole("button", { name: "Allow PDF downloads" }).click();
    await answer(page);
    await expect(
      page.getByRole("status").filter({ hasText: "Readers may download the PDF." }),
    ).toBeVisible();
    expect(
      sql(
        `select meta::text from public.audit_log where action = 'work.settings_changed' ` +
          `and entity_id = ${quote(work.id)} order by id desc limit 1`,
      ),
    ).toBe('{"pdf_download_allowed": {"to": true, "from": false}}');

    // On: an attachment, byte for byte the served copy.
    const allowed = await asDownload(work.id);
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(allowed.headers.get("cache-control")).toBe("private, no-cache");
    expect(allowed.body.equals(bytes)).toBe(true);
    // Never for another file, a cover, a malformed or an unknown work.
    expect((await asDownload(work.id, state.photo.variants[0]!.id)).status).toBe(404);
    expect((await asDownload("not-a-uuid")).status).toBe(404);
    expect((await asDownload("00000000-0000-0000-0000-000000000000")).status).toBe(404);
    expect((await anonymous(`/media/${state.pdf.id}?download=${work.id}`)).status).toBe(404);

    const visitorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await visitorContext.newPage();
    await visitor.goto(`/en/works/${work.slug}`);
    await expect(visitor.getByTestId("pdf-download")).toHaveAttribute(
      "href",
      `/media/${copyId}?download=${work.id}`,
    );
    await visitorContext.close();

    // Unpublishing revokes the download at once; publishing again restores it.
    await setPublished(page, false);
    expect((await asDownload(work.id)).status).toBe(404);
    await setPublished(page, true);
    expect((await asDownload(work.id)).status).toBe(200);

    // Off again: refused again.
    await page.goto(`/admin/media/${state.pdf.id}`);
    await page.getByRole("button", { name: "Turn off PDF downloads" }).click();
    await answer(page);
    await expect(
      page.getByRole("status").filter({ hasText: "PDF downloads turned off." }),
    ).toBeVisible();
    expect((await asDownload(work.id)).status).toBe(404);
  });

  test("original downloads: aal2 administrator only, attachment, no-store", async ({
    page,
    browser,
  }) => {
    const path = `/admin/media/${state.photo.id}/original`;
    const download = await page.request.get(path);
    expect(download.status()).toBe(200);
    expect(sha256(await download.body())).toBe(state.photo.sha256);
    expect(download.headers()["content-disposition"]).toBe(
      `attachment; filename="placeholder-photo.jpg"; filename*=UTF-8''placeholder-photo.jpg`,
    );
    expect(download.headers()["cache-control"]).toBe("private, no-store");
    expect(download.headers()["x-content-type-options"]).toBe("nosniff");
    expect(download.headers()["content-security-policy"]).toBe("default-src 'none'; sandbox");

    // Not an original, unknown, or malformed: 404.
    for (const bad of [state.photo.variants[0]!.id, randomUUID(), "not-a-uuid"]) {
      expect((await page.request.get(`/admin/media/${bad}/original`)).status(), bad).toBe(404);
    }

    // A visitor is sent to sign-in; nothing of the file is returned.
    const visitor = await anonymous(path);
    expect(visitor.status).toBe(303);
    expect(visitor.headers.get("location")).toMatch(/\/admin\/login$/);
    expect(visitor.body.length).toBeLessThan(1000);

    // An administrator with only a password (aal1) is held at MFA.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const aal1 = await context.newPage();
    await aal1.goto("/admin/login");
    await expect(aal1.locator("form[data-ready]")).toBeVisible();
    await aal1.getByLabel("Email address").fill(env("E2E_ADMIN_EMAIL"));
    await aal1.getByLabel("Password").fill(env("E2E_ADMIN_PASSWORD"));
    await aal1.getByRole("button", { name: "Sign in" }).click();
    await expect(aal1).toHaveURL(/\/admin\/mfa$/);
    const held = await aal1.request.get(path, { maxRedirects: 0 });
    expect(held.status()).toBe(303);
    expect(held.headers()["location"]).toMatch(/\/admin\/mfa$/);
    await context.close();
  });

  test("nobody can upload to the unused public bucket; visitors and readers cannot upload at all", async ({
    context,
  }) => {
    const admin = await accessTokenFromCookies(context);
    const reader = await passwordToken(env("E2E_READER_EMAIL"), env("E2E_READER_PASSWORD"));
    const png = await photoLike(8, 8, "png");
    const put = (bucket: string, name: string, token: string | null) =>
      fetch(`${supabaseUrl()}/storage/v1/object/${bucket}/${name}`, {
        method: "POST",
        headers: {
          apikey: publishableKey(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "image/png",
        },
        body: new Uint8Array(png),
      }).then((response) => response.status);
    const before = counts();
    expect(await put("media-public", `${randomUUID()}.png`, admin)).not.toBe(200);
    expect(await put("media-private", `originals/${randomUUID()}.png`, reader)).not.toBe(200);
    expect(await put("media-private", `originals/${randomUUID()}.png`, null)).not.toBe(200);
    expect(await put("media-private", `derived/${randomUUID()}.png`, reader)).not.toBe(200);
    // Even the administrator cannot use another path shape.
    expect(await put("media-private", `elsewhere/${randomUUID()}.png`, admin)).not.toBe(200);
    expect(counts()).toBe(before);
    expect(sql("select count(*) from storage.objects where bucket_id = 'media-public'")).toBe("0");
  });

  test("the media library and a file's page are accessible (axe, WCAG 2.2 AA)", async ({
    page,
  }) => {
    const accessible = async () => {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    };
    await page.goto("/admin/media");
    await expect(page.getByTestId("media-list")).toBeVisible();
    await expect(page.getByRole("button", { name: "Upload" })).toBeEnabled();
    await accessible();
    await page.goto(`/admin/media/${state.pdf.id}`);
    await expect(page.getByTestId("media-uses")).toContainText(work.title);
    await accessible();
  });

  test("Trash: a trashed work's media is not served", async ({ page }) => {
    const variant = state.photo.variants[0]!;
    expect((await anonymous(`/media/${variant.id}`)).status).toBe(200);
    await page.goto(`/admin/works/${work.id}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Move to Trash" }).click();
    await answer(page);
    await expect
      .poll(() =>
        sql(`select deleted_at is not null from public.works where id = ${quote(work.id)}`),
      )
      .toBe("t");
    expect((await anonymous(`/media/${variant.id}`)).status).toBe(404);
    expect((await anonymous(`/media/${state.pdf.copyId}`, { Range: "bytes=0-9" })).status).toBe(
      404,
    );
    expect((await storageGet(variant.path)).status).not.toBe(200);
  });
});
