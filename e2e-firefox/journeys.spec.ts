import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserType,
  type Locator,
  type Page,
} from "@playwright/test";
import { ANSWERED } from "../e2e-auth/answered";
import { newReader } from "../e2e-auth/readers";
import { answer, env, quote, sql } from "../e2e-auth/support";
import { totp } from "../tests/support/totp";

/**
 * INVESTIGATION (owner, 2026-12-30): does an ORDINARY Firefox, as Mozilla publishes it, crash on this
 * site, and can a reader meet that? The pages and steps are those where the test Firefox crashed
 * (docs/security/phase-5-review.md, findings 7, 11, 12 and 13; checklist OI-S27: the help page), without
 * the reload that the other suites use as a workaround.
 *
 * Every journey is made in four ways, so that the result says what is needed for a crash:
 *   with or without the accessibility scanner, and
 *   with the theme changed by the test tool, or by the site's own button as a reader does it.
 * Each way is tried several times (ATTEMPTS), each time with a new session. Everything is tried and
 * noted even after a crash, and ANY crash or fault fails its test: nothing is skipped, retried or
 * expected. This suite replaces no other one; a pass here closes no finding by itself.
 *
 * LOCAL stack, fabricated works and readers only. .github/workflows/released-firefox.yml.
 */
const ATTEMPTS = Number(process.env.ATTEMPTS ?? 5);
const RESULTS = "test-results-released-firefox";
const run = Date.now();
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const KEY = "Rw5-paper-kite-61";
const TEXT = `Placeholder released text ${run} (fabricated).`;
const LOCALES = ["en", "ne"] as const;
const KEYBOARD_PASSWORD = `Placeholder${run % 1000}Kb`;
const addresses = new Map<BrowserContext, string>();
type Theme = "light" | "dark";
type Way = { name: string; scan: boolean; theme: "tool" | "button" };
const WAYS: Way[] = [
  { name: "as a reader: no scanner, the site's own theme button", scan: false, theme: "button" },
  { name: "scanner, the site's own theme button", scan: true, theme: "button" },
  { name: "no scanner, theme simulated by the tool", scan: false, theme: "tool" },
  { name: "scanner and simulated theme", scan: true, theme: "tool" },
];

/** One attempt: what it is doing right now, and what the scanner found. */
class Attempt {
  step = "begins";
  scans = 0;
  constructor(
    readonly page: Page,
    readonly way: Way,
  ) {}
  at(step: string) {
    this.step = step;
  }
  async theme(to: Theme) {
    this.at(`theme ${to} on ${new URL(this.page.url()).pathname}`);
    if (this.way.theme === "tool") {
      await this.page.emulateMedia({ colorScheme: to });
      expect(
        await this.page.evaluate(
          (dark) => matchMedia("(prefers-color-scheme: dark)").matches === dark,
          to === "dark",
        ),
      ).toBe(true);
      return;
    }
    const html = this.page.locator("html");
    const button = this.page.getByTestId("theme-toggle").filter({ visible: true }).first();
    await expect(button).toHaveAttribute("data-ready", "");
    if ((await html.getAttribute("data-theme")) !== to) await button.click();
    await expect(html).toHaveAttribute("data-theme", to);
  }
  async scan() {
    if (!this.way.scan) return;
    this.at(`scan ${++this.scans} on ${new URL(this.page.url()).pathname}`);
    const { violations } = await new AxeBuilder({ page: this.page }).withTags(TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  }
  /** The page in both themes; it stays loaded all the time. */
  async look() {
    await expect(this.page).toHaveTitle(/\S/);
    for (const theme of ["light", "dark", "light"] as const) {
      await this.theme(theme);
      await this.scan();
    }
  }
}

/**
 * How many crash records Firefox itself has written. scripts/ci/firefox-crash-records.mjs collects them in
 * this folder. The message of a failed step does not say reliably whether a page process died, so this
 * decides; without the collector the suite does not start.
 */
const RECORDS = process.env.CRASH_RECORDS;
if (!RECORDS) throw new Error("CRASH_RECORDS is not set: start firefox-crash-records.mjs first");
const crashRecords = () =>
  existsSync(RECORDS) ? readdirSync(RECORDS).filter((name) => name.endsWith(".extra")).length : 0;

/** Makes the same journey again and again in new sessions, and notes how each one ended. */
async function repeat(
  firefox: BrowserType,
  journey: string,
  way: Way,
  begin: (browser: Browser) => Promise<{ context: BrowserContext; page: Page }>,
  steps: (attempt: Attempt) => Promise<void>,
) {
  const bad: string[] = [];
  for (let n = 1; n <= ATTEMPTS; n++) {
    await test.step(`attempt ${n}`, async () => {
      // Counted from before the start: a Firefox that dies while starting, or before the first page, is a
      // failed attempt like any other and gets its line in the notes.
      const before = crashRecords();
      let browser: Browser | undefined;
      let attempt: Attempt | undefined;
      let step = "start the browser";
      let result = "ok";
      let why = "";
      try {
        // A Firefox of its own: after a crash the whole program ends, not only the page.
        browser = await firefox.launch();
        step = "prepare the session and its page";
        const { page } = await begin(browser);
        attempt = new Attempt(page, way);
        await steps(attempt);
      } catch (error) {
        const said = stripVTControlCharacters(String(error));
        why = said.replace(/\s+/g, " ").slice(0, 400);
        result = "fault";
      }
      const version = browser?.version() ?? "did not start";
      const scans = attempt?.scans ?? 0;
      step = attempt?.step ?? step;
      // Firefox writes the record a moment after the process has died.
      await new Promise((done) => setTimeout(done, 1500));
      const crashes = crashRecords() - before;
      // Also when every step went well: then another process of Firefox died, which counts as well.
      if (crashes > 0) result = "crash";
      if (result !== "ok") {
        bad.push(`attempt ${n}: ${result} (${crashes} record) at "${step}": ${why}`);
      }
      await browser?.close().catch(() => undefined);
      mkdirSync(RESULTS, { recursive: true });
      appendFileSync(
        `${RESULTS}/attempts.jsonl`,
        `${JSON.stringify({ journey, way: way.name, n, version, result, crashes, scans, step, why })}\n`,
      );
    });
  }
  expect(bad, `${journey} · ${way.name}`).toEqual([]);
}

const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
const slugs: string[] = [];
/** A published placeholder work, made straight in the database. */
function makeWork(name: string, access: "public" | "protected") {
  const slug = `e2e-released-${name}-${run}-${randomUUID().slice(0, 6)}`;
  slugs.push(slug);
  const id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values ('story', 'published', ${quote(slug)}, 'en', 'Placeholder released', 'Placeholder description (fabricated).',
                        ${quote(doc(TEXT))}::jsonb, 1, now(), ${quote(access)}) returning id),
          d as (insert into public.work_drafts (work_id, title) select id, 'Placeholder released' from w)
     select id from w`,
  );
  return { id, slug };
}
test.afterAll(() => {
  for (const slug of slugs) sql(`delete from public.works where slug = ${quote(slug)}`);
});

/** After a language change the page left behind stays in the document, hidden. Only the shown form counts. */
const preferencesForm = (page: Page) =>
  page.locator('[data-testid="preferences-form"][data-ready]').filter({ visible: true });

/**
 * Moves the focus with the keyboard alone until it is where it should be: Tab while that is ahead, Shift+Tab
 * when it lies behind. A reader may go round through the browser's own bar as well; the test tool would lose
 * the page there. Where the first Tab after signing in lands: e2e-auth/account-pages.spec.ts (OI-S28).
 */
async function tabTo(page: Page, target: Locator) {
  for (let n = 0; n < 120; n++) {
    const where = await target.evaluate((element) => {
      const now = document.activeElement;
      if (now === element) return "here";
      if (!now || now === document.body) return "ahead";
      return now.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING
        ? "behind"
        : "ahead";
    });
    if (where === "here") return;
    await page.keyboard.press(where === "ahead" ? "Tab" : "Shift+Tab");
  }
  throw new Error("not reachable with the keyboard");
}

for (const way of WAYS) {
  test.describe(way.name, () => {
    test("help pages, in both languages and themes (OI-S27)", async ({ playwright }) => {
      await repeat(
        playwright.firefox,
        "help",
        way,
        async (browser) => {
          const context = await browser.newContext({ storageState: ANSWERED });
          return { context, page: await context.newPage() };
        },
        async (attempt) => {
          for (const locale of LOCALES) {
            for (const path of ["", "/request"]) {
              attempt.at(`open /${locale}/help${path}`);
              await attempt.page.goto(`/${locale}/help${path}`);
              await attempt.look();
            }
          }
        },
      );
    });

    test("signed in: preferences, then the language changed without a reload (finding 7)", async ({
      playwright,
    }) => {
      await repeat(
        playwright.firefox,
        "finding 7",
        way,
        (browser) => newReader(browser),
        async (attempt) => {
          const { page } = attempt;
          attempt.at("open the preferences");
          await page.goto("/en/account/preferences");
          for (const [here, there] of [
            ["en", "ne"],
            ["ne", "en"],
          ]) {
            const form = preferencesForm(page);
            await expect(form).toBeVisible();
            await attempt.look();
            attempt.at(`language from ${here} to ${there}`);
            await form.locator(`input[name="preferredLocale"][value="${there}"]`).check();
            await form.locator('button[type="submit"]').click();
            await expect(page).toHaveURL(new RegExp(`/${there}/account/preferences\\?saved=1$`));
          }
          await attempt.look();
        },
      );
    });

    test("a work with Continue reading, then on to the chapter (finding 12)", async ({
      playwright,
    }) => {
      const story = makeWork("story", "public");
      sql(
        `insert into public.work_sections (work_id, position, slug, status, title, published_doc, published_at)
         select ${quote(story.id)}, n, 'c-' || n, 'published', 'Placeholder chapter ' || n, ${quote(doc(TEXT))}::jsonb, now()
         from generate_series(1, 3) n`,
      );
      await repeat(
        playwright.firefox,
        "finding 12",
        way,
        async (browser) => {
          const context = await browser.newContext({ storageState: ANSWERED });
          await context.addInitScript(
            (key) => localStorage.setItem(key, JSON.stringify({ chapter: "c-2", scroll: 0 })),
            `resume:${story.id}`,
          );
          return { context, page: await context.newPage() };
        },
        async (attempt) => {
          const { page } = attempt;
          for (const locale of LOCALES) {
            attempt.at(`open the work (${locale})`);
            await page.goto(`/${locale}/works/${story.slug}`);
            await expect(page.getByTestId("start-over")).toBeVisible({ timeout: 15_000 });
            await attempt.look();
            attempt.at("on to the chapter without a reload");
            await page
              .getByRole("main")
              .locator(`a[href="/${locale}/works/${story.slug}/c-2"]`)
              .filter({ visible: true })
              .first()
              .click();
            await expect(page).toHaveURL(new RegExp(`/${locale}/works/${story.slug}/c-2$`));
            await expect(page.getByRole("main")).toContainText(TEXT);
            await attempt.look();
          }
        },
      );
    });

    test("signed in: the key form, then the work unlocked without a reload (finding 13)", async ({
      playwright,
    }) => {
      const work = makeWork("locked", "protected");
      sql(
        `insert into private.work_access_keys (work_id, key_hash, key_version)
         values (${quote(work.id)}, extensions.crypt(${quote(KEY)}, extensions.gen_salt('bf', 12)), 1)`,
      );
      await repeat(
        playwright.firefox,
        "finding 13",
        way,
        (browser) => newReader(browser),
        async (attempt) => {
          const { page } = attempt;
          for (const locale of LOCALES) {
            // Locked again for the second language.
            sql(`delete from private.work_access_grants where work_id = ${quote(work.id)}`);
            attempt.at(`open the locked work (${locale})`);
            await page.goto(`/${locale}/account/read/${work.slug}`);
            await expect(page.getByTestId("protected-locked")).toBeVisible();
            await attempt.look();
            attempt.at("unlock");
            const form = page.locator("form[data-ready][data-testid=key-form]");
            await form.getByTestId("key-input").fill(KEY);
            await form.getByTestId("key-submit").click();
            await expect(page.locator("body")).toContainText(TEXT);
            await attempt.look();
          }
        },
      );
    });

    test("with the keyboard alone: sign in, preferences, language", async ({ playwright }) => {
      await repeat(
        playwright.firefox,
        "keyboard",
        way,
        async (browser) => {
          const { email, context: first } = await newReader(browser, "Placeholder Keyboard", {
            password: KEYBOARD_PASSWORD,
          });
          await first.close();
          const context = await browser.newContext({ storageState: ANSWERED });
          addresses.set(context, email);
          return { context, page: await context.newPage() };
        },
        async (attempt) => {
          const { page } = attempt;
          attempt.at("open sign-in");
          await page.goto("/en/account/sign-in?next=/en/account/preferences");
          const form = page.locator("form[data-ready]").filter({ visible: true });
          await expect(form).toBeVisible();
          await attempt.look();
          attempt.at("sign in with the keyboard");
          await tabTo(page, form.locator('input[name="email"]'));
          await page.keyboard.type(addresses.get(page.context())!);
          await tabTo(page, form.locator('input[name="password"]'));
          await page.keyboard.type(KEYBOARD_PASSWORD);
          await page.keyboard.press("Enter");
          await expect(page).toHaveURL("/en/account/preferences"); // the whole address
          for (const there of ["ne", "en"]) {
            const preferences = preferencesForm(page);
            await expect(preferences).toBeVisible();
            await attempt.look();
            attempt.at(`language ${there} with the keyboard`);
            await tabTo(page, preferences.locator('input[name="preferredLocale"]:checked'));
            await page.keyboard.press(there === "ne" ? "ArrowUp" : "ArrowDown");
            const wanted = preferences.locator(`input[name="preferredLocale"][value="${there}"]`);
            if (!(await wanted.isChecked())) await page.keyboard.press("ArrowDown");
            await expect(wanted).toBeChecked();
            await tabTo(page, preferences.locator('button[type="submit"]'));
            await page.keyboard.press("Enter");
            await expect(page).toHaveURL(new RegExp(`/${there}/account/preferences\\?saved=1$`));
          }
          await attempt.look();
        },
      );
    });

    test("the author: sign in with the keyboard, set up the code, sign out, sign in with a code (finding 11)", async ({
      playwright,
    }) => {
      const author = { email: env("E2E_ADMIN_EMAIL"), password: env("E2E_ADMIN_PASSWORD") };
      await repeat(
        playwright.firefox,
        "finding 11",
        way,
        async (browser) => {
          // No second factor yet, so that every attempt sets one up.
          sql(
            `delete from auth.mfa_factors where user_id = (select id from auth.users where email = ${quote(author.email)})`,
          );
          const context = await browser.newContext({ storageState: ANSWERED });
          return { context, page: await context.newPage() };
        },
        async (attempt) => {
          const { page } = attempt;
          const form = page.locator("form[data-ready]").filter({ visible: true });
          const signIn = async (time: string) => {
            attempt.at(`open the author's sign-in (${time})`);
            await page.goto("/admin/login");
            await expect(form).toBeVisible();
            await attempt.look();
            attempt.at(`the author signs in with the keyboard (${time})`);
            await tabTo(page, form.locator('input[name="email"]'));
            await page.keyboard.type(author.email);
            await tabTo(page, form.locator('input[name="password"]'));
            await page.keyboard.type(author.password);
            await page.keyboard.press("Enter");
            await expect(page).toHaveURL(/\/admin\/mfa$/);
          };
          const code = async (digits: string) => {
            await tabTo(page, form.locator('input[name="code"]'));
            await page.keyboard.type(digits);
            await page.keyboard.press("Enter");
            await expect(page).toHaveURL(/\/admin$/);
          };
          await signIn("first");
          const setUp = page.getByRole("button", { name: "Set up authenticator" });
          await expect(setUp).toBeEnabled();
          await attempt.look();
          attempt.at("set up the code");
          await tabTo(page, setUp);
          await page.keyboard.press("Enter");
          const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
          await attempt.look();
          attempt.at("the first code");
          await code(totp(secret));
          await attempt.look();
          attempt.at("sign out");
          await page.getByRole("button", { name: "Sign out", exact: true }).click();
          await answer(page);
          await expect(page).toHaveURL(/\/admin\/login$/);
          await signIn("again");
          await expect(form).toBeVisible();
          await attempt.look();
          attempt.at("a later code");
          // Every code counts once; the next one is accepted a little early, as with a phone's clock.
          await code(totp(secret, Date.now() + 30_000));
          await attempt.look();
        },
      );
    });
  });
}

/**
 * The control: a tiny page with nothing of this site. Mozilla bug 2090055 (fixed for Firefox 163): Firefox
 * dies when two separate worlds of scripts, here the scanner and the test tool, read which elements name
 * another one. If this stops and the journeys above stop only with the scanner, the site is not the cause.
 */
test("control: a tiny page without this site, read by the scanner and the tool", async ({
  playwright,
}) => {
  await repeat(
    playwright.firefox,
    "tiny page",
    { name: "scanner, then the tool", scan: true, theme: "tool" },
    async (browser) => {
      const context = await browser.newContext();
      return { context, page: await context.newPage() };
    },
    async (attempt) => {
      attempt.at("a tiny page");
      await attempt.page.setContent(
        '<html lang="en"><title>Tiny</title><main><h1>Tiny</h1><span id="l">Save</span><button aria-labelledby="l"></button></main></html>',
      );
      await new AxeBuilder({ page: attempt.page }).analyze();
      attempt.at("the tool looks for the button by its name");
      await attempt.page.getByRole("button", { name: "Save" }).click({ trial: true });
    },
  );
});
