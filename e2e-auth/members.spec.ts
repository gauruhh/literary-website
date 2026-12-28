import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { ANSWERED } from "./answered";
import { accessTokenFromCookies, emailLink, publishableKey, supabaseUrl } from "./support";

/**
 * What needs an account since 2026-12-28 (owner): the author's four pages elsewhere and the
 * contact form. Here for signed-in readers, on the LOCAL stack with fabricated accounts; guests:
 * e2e/members.spec.ts.
 *
 * Nothing leaves this computer: the pages elsewhere have made-up addresses that the browser is
 * answered for here, and messages go to a mail capture (playwright.config.ts, admin-auth.yml).
 * One capture and one server for all browsers, so the longest sending tests run in Chromium only;
 * the page scans run in Chromium and WebKit (Firefox findings 7, 12 and 13).
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const run = Date.now();
const PASSWORD = `Placeholder${run % 1000}Aa`;
const NAME = "Placeholder Reader";
const PORT = 54_999;
const RECIPIENT = "author@example.org";
const MESSAGE =
  "Placeholder message.\n\n  Second line, kept as it was written: “नमस्ते” & <b>no markup</b>.";
const ELSEWHERE = {
  facebook: "https://www.facebook.com/share/1PlaceHolder/",
  x: "https://x.com/placeholder_x",
  whatsapp: "https://www.whatsapp.com/channel/0000PlaceholderChannel",
  instagram: "https://www.instagram.com/placeholder.ig/",
} as const;
const NETWORKS = Object.keys(ELSEWHERE) as (keyof typeof ELSEWHERE)[];

let people = 0;
const newAddress = () =>
  `e2e-members-${test.info().project.name}-${run}-${(people += 1)}@example.com`;

const account = (page: Page) => page.locator("form[data-ready]").filter({ visible: true });
const form = (page: Page) => page.locator("form[data-testid=contact-form][data-ready]");
const said = (page: Page) => page.getByTestId("contact-message");
const message = (page: Page) => form(page).getByLabel(/^(?:Message|सन्देश)$/);
const send = (page: Page) => form(page).locator("button[type=submit]").click();
const panel = (page: Page) => page.getByTestId("guest-panel");

async function scan(page: Page, target?: Locator) {
  if (test.info().project.name === "firefox") return;
  if (target) await expect(target).toBeVisible();
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

/**
 * The other sites, answered here: nothing is ever asked of them. A redirect to another site
 * cannot be caught on its way (Playwright catches only the first request), so it is taken from
 * the site's own answer and followed as a new request, which can.
 */
async function elsewhere(context: BrowserContext) {
  await context.route(
    (url) => url.hostname !== "127.0.0.1",
    (route) => route.fulfill({ contentType: "text/html", body: "<title>elsewhere</title>" }),
  );
  await context.route(/\/go\/[a-z]+(?:\?|$)/, async (route) => {
    const answer = await route.fetch({ maxRedirects: 0 });
    const to = answer.headers()["location"];
    if (!to?.startsWith("https://")) return route.continue();
    return route.fulfill({
      contentType: "text/html",
      headers: { "Referrer-Policy": answer.headers()["referrer-policy"]! },
      body: `<title>on the way</title><meta http-equiv="refresh" content="0;url=${to}">`,
    });
  });
}

/** Registers on the page that is open now, and follows the link in the confirmation email. */
async function register(page: Page) {
  const email = newAddress();
  const since = Date.now();
  await account(page).locator('input[name="displayName"]').fill(NAME);
  await account(page).locator('input[name="email"]').fill(email);
  await account(page).locator('input[name="password"]').fill(PASSWORD);
  await account(page).locator('input[name="age"]').check();
  await account(page).locator('button[type="submit"]').click();
  await expect(page.getByTestId("entered-email")).toContainText(email);
  await page.goto(await emailLink(email, since, "signup"));
  return email;
}
async function signIn(page: Page, email: string) {
  await account(page).locator('input[name="email"]').fill(email);
  await account(page).locator('input[name="password"]').fill(PASSWORD);
  await account(page).locator('button[type="submit"]').click();
}
async function newReader(browser: Browser, locale: "en" | "ne" = "en") {
  const context = await browser.newContext({ storageState: ANSWERED });
  await elsewhere(context);
  const page = await context.newPage();
  await page.goto(`/${locale}/account/sign-up`);
  const email = await register(page);
  await expect(page).toHaveURL(/\/account\?welcome=1$/);
  return { context, page, email };
}
/** Supabase ends every session of this reader; the browser keeps its cookie and knows nothing. */
async function endSession(context: BrowserContext) {
  const token = (await accessTokenFromCookies(context))!;
  const answer = await fetch(`${supabaseUrl()}/auth/v1/logout?scope=global`, {
    method: "POST",
    headers: { apikey: publishableKey(), Authorization: `Bearer ${token}` },
  });
  expect(answer.status).toBe(204);
}

test.describe("the author's pages elsewhere", () => {
  test("a signed-in reader: each icon opens its own page in a new tab, out of reach of this one", async ({
    browser,
  }) => {
    const { context, page } = await newReader(browser);
    for (const locale of ["en", "ne"] as const) {
      await page.goto(`/${locale}/about`);
      const links = page.locator(".about .social-link");
      await expect(links).toHaveCount(4);
      // Signed in or not, the page itself says no address.
      const html = await page.content();
      for (const address of Object.values(ELSEWHERE)) expect(html).not.toContain(address);
      for (const [index, network] of NETWORKS.entries()) {
        const opened = context.waitForEvent("page");
        await links.nth(index).click();
        const tab = await opened;
        await tab.waitForURL(ELSEWHERE[network]);
        expect(await tab.evaluate(() => [window.opener, document.referrer])).toEqual([null, ""]);
        await tab.close();
      }
      await expect(page).toHaveURL(new RegExp(`/${locale}/about$`));
    }
    // Asked directly: a private answer for this reader only, and only for a page being opened.
    for (const network of NETWORKS) {
      const answer = await page.request.get(`/go/${network}`, { maxRedirects: 0 });
      expect(answer.status()).toBe(303);
      expect(answer.headers()["location"]).toBe(ELSEWHERE[network]);
      expect(answer.headers()["cache-control"]).toMatch(/private.*no-store/);
      const frame = await page.request.get(`/go/${network}`, {
        maxRedirects: 0,
        headers: { "sec-fetch-dest": "iframe" },
      });
      expect([frame.status(), frame.headers()["location"]]).toEqual([204, undefined]);
      // The next visitor, without the cookie, gets nothing of it.
      const guest = await browser.newContext({ storageState: ANSWERED });
      const refused = await guest.request.get(`/go/${network}`, { maxRedirects: 0 });
      expect(refused.headers()["location"]).toBe(`/ne/go/${network}`);
      await guest.close();
    }
    await context.close();
  });

  test("a guest signs in or registers, and goes on to the page they asked for, in their language", async ({
    browser,
  }) => {
    const reader = await newReader(browser, "ne");
    await reader.context.close();
    const context = await browser.newContext({ storageState: ANSWERED });
    await elsewhere(context);
    const page = await context.newPage();
    // Signing in.
    await page.goto("/ne/contact");
    const opened = context.waitForEvent("page");
    await page.locator('.site-footer .social-link[href^="/go/instagram"]').click();
    const tab = await opened;
    await expect(tab).toHaveURL(/\/ne\/go\/instagram$/);
    await expect(panel(tab)).toContainText("Instagram खोल्न साइन इन गर्नुहोस्");
    await scan(tab, panel(tab));
    await panel(tab).getByRole("link", { name: "साइन इन गर्नुहोस्" }).click();
    await expect(tab).toHaveURL(/\/ne\/account\/sign-in\?next=%2Fne%2Fgo%2Finstagram$/);
    await signIn(tab, reader.email);
    await tab.waitForURL(ELSEWHERE.instagram);
    await tab.close();
    await context.clearCookies();

    // Registering, in English: the confirmation email leads on to the same place.
    const next = await context.newPage();
    await next.goto("/go/facebook?lang=en");
    await panel(next).getByRole("link", { name: "Create an account" }).click();
    await expect(next).toHaveURL(/\/en\/account\/sign-up\?next=%2Fen%2Fgo%2Ffacebook$/);
    await register(next);
    await next.waitForURL(ELSEWHERE.facebook);
    // Signed in now: the sign-in page itself leads on too.
    const again = await context.newPage();
    await again.goto("/en/account/sign-in?next=%2Fen%2Fgo%2Fx");
    await again.waitForURL(ELSEWHERE.x);
    await context.close();
  });

  test("an ended session counts as none, also while its cookie is still there", async ({
    browser,
  }) => {
    const { context, page } = await newReader(browser);
    await endSession(context);
    expect(await accessTokenFromCookies(context)).not.toBeNull();
    const answer = await page.request.get("/go/whatsapp?lang=en", { maxRedirects: 0 });
    expect(answer.headers()["location"]).toBe("/en/go/whatsapp");
    await page.goto("/go/whatsapp?lang=en");
    await expect(panel(page)).toContainText("Sign in to open WhatsApp channel");
    await page.goto("/en/contact");
    await expect(panel(page)).toContainText("Sign in to write to the author");
    await expect(page.getByTestId("contact-form")).toHaveCount(0);
    await context.close();
  });
});

test.describe("contact", () => {
  let server: Server;
  let got: { headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];
  /** What the capture answers: accepted, refused, or nothing at all. */
  let answer: number | "drop" = 200;

  test.beforeAll(async () => {
    server = createServer((request, response) => {
      let text = "";
      request.on("data", (chunk) => (text += chunk));
      request.on("end", () => {
        got.push({ headers: request.headers, body: JSON.parse(text) as Record<string, unknown> });
        if (answer === "drop") return request.socket.destroy();
        response.statusCode = answer;
        response.end("{}");
      });
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(PORT, "127.0.0.1", resolve);
    });
  });
  test.afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  test.beforeEach(() => {
    got = [];
    answer = 200;
  });
  async function open(browser: Browser, locale: "en" | "ne" = "en") {
    const reader = await newReader(browser, locale);
    await reader.page.goto(`/${locale}/contact`);
    await expect(form(reader.page)).toBeVisible();
    return reader;
  }

  test("the account's name and address are filled in; a message reaches the author only", async ({
    browser,
  }) => {
    const { context, page, email } = await open(browser);
    for (const [locale, names, button] of [
      ["ne", ["तपाईंको नाम", "तपाईंको इमेल ठेगाना", "सन्देश"], "सन्देश पठाउनुहोस्"],
      ["en", ["Your name", "Your email address", "Message"], "Send message"],
    ] as const) {
      await page.goto(`/${locale}/contact`);
      const [name, address, words] = names.map((label) =>
        form(page).getByLabel(label, { exact: true }),
      );
      await expect(name!).toHaveValue(NAME);
      await expect(address!).toHaveValue(email);
      for (const shown of [name!, address!]) await expect(shown).not.toBeEditable();
      await expect(form(page).getByRole("button", { name: button })).toBeEnabled();
      // By keyboard, and never into the trap for scripts.
      await name!.focus();
      for (const next of [address!, words!]) {
        await page.keyboard.press("Tab");
        await expect(next).toBeFocused();
      }
      // The private address, the provider and the key are nowhere in what the browser gets.
      const html = await page.content();
      for (const secret of [RECIPIENT, String(PORT), "placeholder-not-a-key", "@gmail"]) {
        expect(html).not.toContain(secret);
      }
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        await scan(page, form(page));
      }
    }
    // Whatever the page is made to say about the sender, the account decides.
    await form(page).evaluate((el: HTMLFormElement) => {
      for (const input of el.querySelectorAll<HTMLInputElement>("input[readonly]")) {
        input.name = input.type === "email" ? "email" : "name";
        input.value = "forged@example.org";
      }
    });
    await message(page).fill(MESSAGE);
    await send(page);
    const done = page.getByTestId("contact-sent");
    await expect(done.getByRole("heading")).toHaveText("Your message has been sent");
    await expect(done.getByRole("heading")).toBeFocused();
    expect(got).toHaveLength(1);
    const { headers, body } = got[0]!;
    expect(headers.authorization).toMatch(/^Bearer /);
    expect(headers["idempotency-key"]).toMatch(/^[0-9a-f]{64}$/);
    expect(body).toMatchObject({ to: [RECIPIENT], reply_to: email });
    expect(String(body.from)).not.toContain(email);
    expect(String(body.subject)).toContain(NAME);
    expect(JSON.stringify(body)).not.toContain("forged");
    // Exactly as written, line breaks and all.
    expect(String(body.text).endsWith(MESSAGE)).toBe(true);
    await scan(page, done);
    // Another message starts with an empty form.
    await done.getByRole("link", { name: "Write another message" }).click();
    await expect(message(page)).toHaveValue("");
    await context.close();
  });

  test("refused, lost or offline: it says so, keeps every word, and the retry is one message", async ({
    browser,
  }) => {
    const { context, page } = await open(browser);
    await message(page).fill(MESSAGE);
    await context.setOffline(true);
    await send(page);
    await expect(said(page)).toHaveText(/You are offline/);
    await expect(message(page)).toHaveValue(MESSAGE);
    await context.setOffline(false);
    expect(got).toHaveLength(0);
    for (const problem of [500, "drop"] as const) {
      answer = problem;
      await send(page);
      await expect(said(page)).toHaveText(/could not be sent/);
      await expect(page.getByTestId("contact-sent")).toHaveCount(0);
      await expect(message(page)).toHaveValue(MESSAGE);
    }
    answer = 200;
    await send(page);
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    // The provider can tell that these are one message (Idempotency-Key).
    expect(got).toHaveLength(3);
    expect(new Set(got.map(({ headers }) => headers["idempotency-key"])).size).toBe(1);
    await context.close();
  });

  test("the sign-in ended while writing: nothing is sent, every word stays, and it can go on", async ({
    browser,
  }) => {
    const { context, page, email } = await open(browser);
    await message(page).fill(MESSAGE);
    await endSession(context);
    await send(page);
    await expect(said(page)).toHaveText(/Your sign-in has ended/);
    await expect(message(page)).toHaveValue(MESSAGE);
    expect(got).toHaveLength(0);
    await scan(page, form(page));
    // Signing in happens in a tab of its own; this page keeps the words.
    const opened = context.waitForEvent("page");
    await page.getByTestId("contact-sign-in").click();
    const tab = await opened;
    await signIn(tab, email);
    await expect(tab).toHaveURL(/\/(?:en|ne)\/contact$/);
    await tab.close();
    await send(page);
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    expect(got).toHaveLength(1);
    expect(String(got[0]!.body.text).endsWith(MESSAGE)).toBe(true);
    await context.close();
  });

  test("an empty message is marked and gets the focus; the trap for scripts sends nothing", async ({
    browser,
  }) => {
    const { context, page } = await open(browser);
    // Past the browser's own checks, like a script would.
    await form(page).evaluate((el: HTMLFormElement) => (el.noValidate = true));
    await message(page).fill("   ");
    await send(page);
    await expect(said(page)).toHaveText("Please check the marked fields.");
    await expect(message(page)).toHaveAttribute("aria-invalid", "true");
    await expect(message(page)).toBeFocused();
    await message(page).fill("Placeholder message");
    await form(page)
      .locator('input[name="website"]')
      .evaluate((el: HTMLInputElement) => (el.value = "https://example.org"));
    await send(page);
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    expect(got).toHaveLength(0);
    await context.close();
  });

  test("one reader can send five messages in an hour, then has to wait", async ({
    browser,
  }, info) => {
    test.skip(info.project.name !== "chromium", "the limit for everyone is shared");
    const { context, page } = await open(browser);
    for (let n = 1; n <= 6; n += 1) {
      await message(page).fill(`Placeholder message ${n}`);
      await send(page);
      if (n === 6) break;
      await page.getByRole("link", { name: "Write another message" }).click();
    }
    await expect(said(page)).toHaveText(/Several messages were sent just now/);
    await expect(message(page)).toHaveValue("Placeholder message 6");
    expect(got).toHaveLength(5);
    await context.close();
  });

  test("without JavaScript: sent, or everything typed is given back", async ({ browser }, info) => {
    test.skip(info.project.name !== "chromium", "the limit for everyone is shared");
    const reader = await newReader(browser);
    const context = await browser.newContext({
      javaScriptEnabled: false,
      storageState: await reader.context.storageState(),
    });
    await reader.context.close();
    const page = await context.newPage();
    await page.goto("/en/contact");
    const plain = page.getByTestId("contact-form");
    await plain.getByLabel("Message").fill("Placeholder message");
    answer = 500;
    await plain.getByRole("button").click();
    await expect(page.getByTestId("contact-message")).toHaveText(/could not be sent/);
    await expect(plain.getByLabel("Message")).toHaveValue("Placeholder message");
    answer = 200;
    await plain.getByRole("button").click();
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    expect(got).toHaveLength(2);
    await context.close();
  });
});
