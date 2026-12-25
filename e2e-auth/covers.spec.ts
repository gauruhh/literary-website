import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { answer, quote, signInWithCode, sql } from "./support";

/**
 * The three cover corrections (owner, 2026-12-25 and 2026-12-26), on the LOCAL stack with
 * fabricated works and pictures only, in all three browsers.
 *
 * - COVER-01: a cover of any shape (portrait, landscape, square, very tall, very wide) is seen
 *   whole and in proportion everywhere it is shown, on desktop and phone, in both languages and
 *   both themes.
 * - COVER-02: a cover's saved description reaches readers at once, on every work that has it.
 * - COVER-03: a shared image becomes the cover of a chosen work without a second upload; a
 *   published work asks first; one work's cover never changes another's; the image stays shared.
 *
 * The page scan runs in Chromium and WebKit (Firefox: findings 7, 12 and 13).
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const run = Date.now();
const STORAGE = `test-results/covers-admin-${run}.json`;

const SHAPES = {
  portrait: [1000, 1500, "#35506b"],
  landscape: [1500, 1000, "#6b3b4d"],
  square: [1200, 1200, "#3f6b52"],
  tall: [500, 2000, "#5a4a80"],
  wide: [2000, 500, "#80602f"],
} as const;
type Shape = keyof typeof SHAPES;
const file = (shape: Shape) => `cover-${shape}-${run}.png`;

/** A plain fabricated picture with a frame at its very edge. */
const picture = ([width, height, background]: (typeof SHAPES)[Shape]) =>
  sharp({ create: { width, height, channels: 3, background } })
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="10" y="10" width="${width - 20}" height="${height - 20}" fill="none" stroke="#fff" stroke-width="20"/><circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="#fff"/></svg>`,
        ),
      },
    ])
    .png()
    .toBuffer();

type Fixture = {
  key: string;
  kind: "poem" | "story" | "essay" | "manga";
  shape: Shape;
  status?: "draft";
  access?: "protected";
  id: string;
};
const works: Fixture[] = [
  { key: "story-one", kind: "story", shape: "portrait", id: "" },
  { key: "story-two", kind: "story", shape: "tall", id: "" },
  { key: "story-three", kind: "story", shape: "wide", id: "" },
  { key: "essay-one", kind: "essay", shape: "landscape", id: "" },
  { key: "manga-one", kind: "manga", shape: "square", id: "" },
  { key: "manga-two", kind: "manga", shape: "landscape", id: "" },
  { key: "poem-one", kind: "poem", shape: "portrait", id: "" },
  { key: "locked", kind: "story", shape: "portrait", access: "protected", id: "" },
  { key: "draft", kind: "story", shape: "portrait", status: "draft", id: "" },
];
const work = (key: string) => works.find((item) => item.key === key)!;
const slug = (key: string) => `e2e-cover-${key}-${run}`;
const title = (key: string) => `Placeholder cover ${key} ${run}`;
const shelf = { id: "", slug: `e2e-cover-shelf-${run}`, title: `Placeholder cover shelf ${run}` };

const coverOf = (key: string) =>
  sql(
    `select coalesce(cover_media_id::text, '') from public.works where id = ${quote(work(key).id)}`,
  );
const originals = () =>
  sql(
    `select count(*) from public.media where role = 'original' and filename like ${quote(`cover-%-${run}.png`)}`,
  );
const mediaId = (shape: Shape) =>
  sql(`select id from public.media where role = 'original' and filename = ${quote(file(shape))}`);

test.beforeAll(() => {
  for (const item of works) {
    const text = JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Placeholder text (fabricated)." }] },
      ],
    });
    item.id = sql(
      `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                  values (${quote(item.kind)}, ${quote(item.status ?? "published")}, ${quote(slug(item.key))}, 'en', ${quote(title(item.key))}, 'Placeholder description (fabricated).',
                          ${quote(text)}::jsonb, 1, now(), ${quote(item.access ?? "public")})
                  returning id),
            d as (insert into public.work_drafts (work_id, title) select id, ${quote(title(item.key))} from w)
       select id from w`,
    );
  }
});

test.afterAll(() => {
  if (shelf.id) sql(`delete from public.collections where id = ${quote(shelf.id)}`);
  for (const item of works) {
    if (item.id) sql(`delete from public.works where id = ${quote(item.id)}`);
  }
});

/** Opens a picture's own page in the media library. */
const openFile = (page: Page, shape: Shape) => page.goto(`/admin/media/${mediaId(shape)}`);
const cover = (page: Page) => page.getByTestId("work-cover").locator("img");

/**
 * On the picture's page, chooses a work for it; returns the question asked. It must ask when
 * readers would see the change or a cover is replaced, and must not otherwise.
 */
async function setCover(page: Page, shape: Shape, key: string, yes = true) {
  const asks = work(key).status !== "draft" || coverOf(key) !== "";
  const form = page.getByTestId("shared-cover-form");
  await form.getByLabel("Use as the cover of a work").selectOption(work(key).id);
  await form.getByRole("button", { name: `Use as cover: ${file(shape)}` }).click();
  const question = asks ? await answer(page, yes) : "";
  if (yes) {
    await expect(
      page.getByRole("button", { name: `Remove as cover of ${slug(key)}: ${file(shape)}` }),
    ).toBeVisible();
  }
  return question;
}

test("set up: signed in, five shared pictures, and the catalogue knows the works", async ({
  page,
  context,
}) => {
  shelf.id = sql(
    `with c as (insert into public.collections (kind, status, slug, lang, title, published_at)
                values ('collection', 'published', ${quote(shelf.slug)}, 'en', ${quote(shelf.title)}, now()) returning id)
     select id from c`,
  );
  sql(
    `insert into public.collection_items (collection_id, work_id, position)
     values (${quote(shelf.id)}, ${quote(work("story-one").id)}, 1)`,
  );
  await signInWithCode(page);
  await context.storageState({ path: STORAGE });
  await page.goto(`/admin/collections/${shelf.id}`);
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Details saved." })).toBeVisible();
});

test.describe("covers", () => {
  test.use({ storageState: STORAGE });

  test("five shared pictures are uploaded once", async ({ page }) => {
    await page.goto("/admin/media");
    const form = page.getByTestId("media-upload-form");
    await expect(form.getByRole("button", { name: "Upload" })).toBeEnabled();
    await form.getByLabel("Belongs to").selectOption({ label: "Shared image (no work)" });
    await form.getByLabel("Files").setInputFiles(
      await Promise.all(
        (Object.keys(SHAPES) as Shape[]).map(async (shape) => ({
          name: file(shape),
          mimeType: "image/png",
          buffer: await picture(SHAPES[shape]),
        })),
      ),
    );
    await form.getByRole("button", { name: "Upload" }).click();
    await expect(page.getByTestId("upload-list").locator("li[data-phase=done]")).toHaveCount(5, {
      timeout: 120_000,
    });
    expect(originals()).toBe("5");
  });

  test("COVER-03: a shared image becomes a chosen work's cover; a published work asks first", async ({
    page,
  }) => {
    await openFile(page, "portrait");
    const form = page.getByTestId("shared-cover-form");
    const button = form.getByRole("button", { name: `Use as cover: ${file("portrait")}` });
    const select = form.getByLabel("Use as the cover of a work");
    await expect(button).toBeDisabled(); // no work chosen yet

    // A draft without a cover: no question, and the page says readers see nothing.
    await select.selectOption(work("draft").id);
    await expect(form.getByTestId("shared-cover-effect")).toHaveText(
      "This work is not published: readers see nothing yet.",
    );
    expect(await setCover(page, "portrait", "draft")).toBe("");
    expect(coverOf("draft")).toBe(mediaId("portrait"));

    // A published work: refused at the question, nothing changes; accepted, it is set.
    await setCover(page, "portrait", "story-one", false);
    await expect(button).toBeEnabled();
    expect(coverOf("story-one")).toBe("");
    const question = await setCover(page, "portrait", "story-one");
    expect(question).toContain(title("story-one"));
    expect(question).toContain("readers will see the change at once");
    expect(coverOf("story-one")).toBe(mediaId("portrait"));

    // The same picture for other works too; the first two keep it, and it was not copied.
    for (const key of ["poem-one", "locked"]) await setCover(page, "portrait", key);
    for (const key of ["draft", "story-one", "poem-one", "locked"]) {
      expect(coverOf(key), key).toBe(mediaId("portrait"));
    }
    // A work that already has this cover is no longer offered.
    await expect(select.locator(`option[value="${work("story-one").id}"]`)).toHaveCount(0);

    for (const item of works.filter((one) => one.shape !== "portrait")) {
      await openFile(page, item.shape);
      await setCover(page, item.shape, item.key);
    }
    expect(originals()).toBe("5");
    expect(
      sql(
        `select count(*) from public.media where role = 'original' and work_id is null and filename like ${quote(`cover-%-${run}.png`)}`,
      ),
    ).toBe("5");
  });

  test("COVER-03: replacing and removing one work's cover leaves the others alone", async ({
    page,
    browser,
  }) => {
    await openFile(page, "square");
    // Replacing names the earlier file, which stays in the library.
    const question = await setCover(page, "square", "poem-one");
    expect(question).toContain(`replaces the present cover (${file("portrait")})`);
    expect(coverOf("poem-one")).toBe(mediaId("square"));
    expect(coverOf("manga-one")).toBe(mediaId("square"));
    expect(coverOf("story-one")).toBe(mediaId("portrait"));

    // Removed from one work only, and gone for its readers at once.
    await page
      .getByRole("button", { name: `Remove as cover of ${slug("poem-one")}: ${file("square")}` })
      .click();
    expect(await answer(page)).toContain("readers will see the change at once");
    await expect.poll(() => coverOf("poem-one")).toBe("");
    expect(coverOf("manga-one")).toBe(mediaId("square"));
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await context.newPage();
    await visitor.goto(`/en/works/${slug("poem-one")}`);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(title("poem-one"));
    await expect(cover(visitor)).toHaveCount(0);
    await visitor.goto(`/en/works/${slug("manga-one")}`);
    await expect(cover(visitor)).toBeVisible();

    // The draft and its picture stay private; the original is never served.
    expect((await visitor.request.get(`/en/works/${slug("draft")}`)).status()).toBe(404);
    expect((await visitor.request.get(`/media/${mediaId("portrait")}`)).status()).toBe(404);
    // A protected work shows no artwork on cards, as before.
    await visitor.goto(`/en/search?q=${run}`);
    const locked = visitor.locator(".result-row", { hasText: title("locked") });
    await expect(locked).toHaveCount(1);
    await expect(locked.locator("img")).toHaveCount(0);
    await context.close();

    await openFile(page, "portrait");
    await setCover(page, "portrait", "poem-one");
    expect(originals()).toBe("5");
  });

  test("COVER-02: a saved description reaches every work with that cover, at once", async ({
    page,
    browser,
  }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await context.newPage();
    const alt = async (key: string, locale: string) => {
      await visitor.goto(`/${locale}/works/${slug(key)}`);
      return cover(visitor).getAttribute("alt");
    };
    // Read first, so the pages are cached with the old (empty) description.
    for (const key of ["story-one", "poem-one", "essay-one"]) {
      for (const locale of ["en", "ne"]) expect(await alt(key, locale)).toBe("");
    }
    await openFile(page, "portrait");
    for (const text of ["Placeholder description one", "Placeholder description two"]) {
      await page.getByLabel("Alternative text (English)").fill(text);
      await page.getByLabel("Alternative text (Nepali)").fill(`नमुना ${text}`);
      const saved = page.waitForResponse(
        (response) => response.request().method() === "POST" && response.ok(),
      );
      await page.getByRole("button", { name: "Save alternative text" }).click();
      await saved;
      await expect(page.getByText("Alternative text saved.")).toBeVisible();
      for (const key of ["story-one", "poem-one"]) {
        expect(await alt(key, "en"), key).toBe(text);
        expect(await alt(key, "ne"), key).toBe(`नमुना ${text}`);
      }
      expect(await alt("essay-one", "en")).toBe(""); // another picture keeps its own
    }
    await context.close();
  });

  for (const view of [
    { name: "desktop, light, English", locale: "en", width: 1440, colorScheme: "light" },
    { name: "desktop, dark, Nepali", locale: "ne", width: 1440, colorScheme: "dark" },
    { name: "phone, dark, English", locale: "en", width: 390, colorScheme: "dark" },
    { name: "phone, light, Nepali", locale: "ne", width: 390, colorScheme: "light" },
  ] as const) {
    test(`COVER-01: every cover is seen whole and in proportion (${view.name})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        viewport: { width: view.width, height: view.width < 700 ? 844 : 900 },
        colorScheme: view.colorScheme,
      });
      const page = await context.newPage();
      let seen = 0;
      for (const path of [
        "",
        "/latest",
        "/stories",
        "/writings",
        "/manga",
        `/search?q=${run}`,
        ...["story-one", "story-two", "story-three", "manga-one"].map(
          (key) => `/works/${slug(key)}`,
        ),
      ]) {
        await page.goto(`/${view.locale}${path}`);
        const covers = page.locator(
          "main :is(.card-art, .feature-art, .result-cover, [data-testid=work-cover]) img",
        );
        await expect(covers.first(), path).toBeVisible();
        for (const image of await covers.all()) {
          await image.scrollIntoViewIfNeeded();
          await expect
            .poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
            .toBeGreaterThan(0);
          const seenAs = await image.evaluate((el: HTMLImageElement) => {
            const box = el.getBoundingClientRect();
            const frame = el.parentElement!.getBoundingClientRect();
            const style = getComputedStyle(el);
            const edge = (value: string) => parseFloat(value) || 0;
            const width = box.width - edge(style.borderLeftWidth) - edge(style.borderRightWidth);
            const height = box.height - edge(style.borderTopWidth) - edge(style.borderBottomWidth);
            return {
              inside:
                box.top >= frame.top - 1 &&
                box.bottom <= frame.bottom + 1 &&
                box.left >= frame.left - 1 &&
                box.right <= frame.right + 1,
              // Without object-fit: contain, the box itself must have the picture's shape.
              shape: Math.abs(width / height / (el.naturalWidth / el.naturalHeight) - 1),
              fit: style.objectFit,
              size: `${Math.round(box.width)}x${Math.round(box.height)} in ${Math.round(frame.width)}x${Math.round(frame.height)}`,
            };
          });
          expect(seenAs.inside, `${path}: ${seenAs.size}`).toBe(true);
          if (seenAs.fit !== "contain")
            expect(seenAs.shape, `${path}: ${seenAs.size}`).toBeLessThan(0.02);
          seen += 1;
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          `${path}: no sideways scrolling`,
        ).toBeLessThanOrEqual(0);
      }
      expect(seen).toBeGreaterThanOrEqual(12);
      await context.close();
    });
  }

  test("a picture's page with its list of works is accessible, on desktop and phone", async ({
    page,
  }, testInfo) => {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await openFile(page, "portrait");
      await expect(page.getByTestId("shared-cover-form")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      if (testInfo.project.name === "firefox") continue;
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    }
  });
});
