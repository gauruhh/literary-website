import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Help & Support (the owner's design 05 and decision 1, 2026-12-28): open to everyone, because
 * someone who cannot sign in needs it most, while Contact stays for signed-in readers
 * (e2e/members.spec.ts). Made-up people; messages go to a capture on this computer
 * (playwright.config.ts), never out.
 */
const PORT = 54_999;
const RECIPIENT = "author@example.org";
const TOPICS = {
  account: ["Account access", "खातामा पहुँच"],
  privacy: ["Privacy concern", "गोपनीयतासम्बन्धी चासो"],
  copyright: ["Copyright complaint", "प्रतिलिपि अधिकारको उजुरी"],
  safety: ["Safety report", "सुरक्षासम्बन्धी उजुरी"],
} as const;
const LOCALES = ["en", "ne"] as const;
const MESSAGE = "Placeholder request.\n\n  Second line: “नमस्ते” & <b>no markup</b>.";

const form = (page: Page) => page.locator("[data-testid=help-form][data-ready]");
const said = (page: Page) => page.getByTestId("help-message");
const field = (page: Page, name: string) => form(page).locator(`[name="${name}"]`);
const send = (page: Page) => form(page).locator("button[type=submit]").click();
let people = 0;
const someone = () => `help-${test.info().project.name}-${Date.now()}-${(people += 1)}@example.com`;
async function fill(page: Page, email = someone()) {
  await field(page, "email").fill(email);
  await field(page, "message").fill(MESSAGE);
  return email;
}

/** What of the page's own content reaches out of the window, by its class. */
const tooWide = (page: Page) =>
  page
    .locator("main *")
    .evaluateAll((all) =>
      all
        .filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => `${el.tagName}.${el.className}`),
    );

test.beforeEach(async ({ context, baseURL }) => {
  // The page itself; the cookie banner has its own tests (e2e/consent.spec.ts).
  await context.addCookies([{ name: "cookie-choice", value: "essential", url: baseURL! }]);
});

test("a guest reaches every topic from the footer, in both languages, without signing in", async ({
  page,
}) => {
  test.slow();
  for (const [at, locale] of LOCALES.entries()) {
    await page.goto(`/${locale}`);
    await page.locator(`.site-footer a[href="/${locale}/help"]`).click();
    for (const [topic, names] of Object.entries(TOPICS)) {
      await expect(page).toHaveURL(new RegExp(`/${locale}/help$`));
      const link = page.getByRole("link", { name: names[at]!, exact: true });
      await expect(link).toHaveAccessibleDescription(/\S/);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/help/${topic}$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(names[at]!);
      await expect(form(page).getByRole("button")).toBeEnabled();
      await page.goBack();
    }
    // Writing to the author stays for readers with an account.
    await page.locator(`main a[href="/${locale}/contact"]`).click();
    await expect(page.getByTestId("guest-panel")).toBeVisible();
  }
  expect((await page.request.get("/en/help/other")).status()).toBe(404);
});

test("private by nature: never cached, a strict policy, nothing about the recipient", async ({
  request,
}) => {
  for (const path of ["/en/help", "/en/help/account", "/ne/help/copyright"]) {
    const answer = await request.get(path);
    expect(answer.headers()["cache-control"]).toMatch(/private.*no-store/);
    expect(answer.headers()["content-security-policy"]).toMatch(/script-src [^;]*'nonce-/);
    const html = await answer.text();
    for (const secret of [RECIPIENT, String(PORT), "placeholder-not-a-key", "@gmail"]) {
      expect(html).not.toContain(secret);
    }
  }
});

test("axe-clean in both themes, inside every width, also with larger text", async ({ page }) => {
  test.slow();
  for (const locale of LOCALES) {
    for (const path of ["", ...Object.keys(TOPICS).map((topic) => `/${topic}`)]) {
      await page.goto(`/${locale}/help${path}`);
      if (path) await expect(form(page)).toBeVisible();
      await expect(page.locator("[data-testid=theme-toggle][data-ready]")).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(violations.map((v) => `${locale}${path} ${colorScheme} ${v.id}`)).toEqual([]);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        path,
      ).toBeLessThanOrEqual(0);
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      expect(await tooWide(page), path).toEqual([]);
    }
  }
});

test.describe("sending", () => {
  test.describe.configure({ mode: "serial" });
  let server: Server;
  let got: { headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];
  let answer: number | "drop" | "wait" = 200;

  test.beforeAll(async () => {
    server = createServer((request, response) => {
      let text = "";
      request.on("data", (chunk) => (text += chunk));
      request.on("end", () => {
        got.push({ headers: request.headers, body: JSON.parse(text) as Record<string, unknown> });
        if (answer === "drop") return request.socket.destroy();
        response.statusCode = typeof answer === "number" ? answer : 200;
        setTimeout(() => response.end("{}"), answer === "wait" ? 1_500 : 0);
      });
    });
    if (capture())
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(PORT, "127.0.0.1", resolve);
      });
  });
  test.afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  /** One capture for the server under test: on CI the browsers run side by side. */
  const capture = () => !process.env.CI || test.info().project.name === "desktop-chromium";
  test.beforeEach(() => {
    test.skip(!capture(), "one mail capture for all browsers");
    got = [];
    answer = 200;
  });

  test("a request reaches the author only, exactly as written; pressed twice, sent once", async ({
    page,
  }) => {
    await page.goto("/en/help/copyright");
    await field(page, "reason").selectOption("agent");
    await field(page, "original").fill("Placeholder original");
    await field(page, "page").fill("/en/works/placeholder");
    const email = await fill(page);
    answer = "wait";
    await form(page).getByRole("button").dblclick();
    const done = page.getByTestId("help-sent");
    await expect(done.getByRole("heading")).toHaveText("Your request was sent");
    await expect(done.getByRole("heading")).toBeFocused();
    expect(got).toHaveLength(1);
    const { headers, body } = got[0]!;
    expect(headers["idempotency-key"]).toMatch(/^[0-9a-f]{64}$/);
    expect(body).toMatchObject({
      to: [RECIPIENT],
      reply_to: email,
      subject: "Gauruh help: Copyright complaint (Acts for the rights holder)",
    });
    expect(String(body.text)).toContain("Original work: Placeholder original");
    expect(String(body.text).endsWith(MESSAGE)).toBe(true);
    await done.getByRole("link").click();
    await expect(field(page, "message")).toHaveValue("");
    await expect(field(page, "email")).toHaveValue("");
  });

  test("offline, lost or refused: it says so and keeps everything; the retry goes out", async ({
    page,
    context,
  }) => {
    await page.goto("/en/help/account?reason=review");
    // The way from a notice about the account.
    await expect(field(page, "reason")).toHaveValue("review");
    await field(page, "reason").selectOption("misuse");
    const email = await fill(page);
    const kept = async () => {
      await expect(field(page, "reason")).toHaveValue("misuse");
      await expect(field(page, "email")).toHaveValue(email);
      await expect(field(page, "message")).toHaveValue(MESSAGE);
    };
    await context.setOffline(true);
    await send(page);
    await expect(said(page)).toHaveText(/offline/i);
    await kept();
    await context.setOffline(false);
    expect(got).toHaveLength(0);
    answer = "drop";
    await send(page);
    await expect(said(page)).toHaveText(/was not sent/);
    await kept();
    answer = 200;
    await send(page);
    await expect(page.getByTestId("help-sent")).toBeVisible();
    // The provider can tell that both were one request.
    expect(new Set(got.map(({ headers }) => headers["idempotency-key"])).size).toBe(1);
  });

  test("what is missing is marked and has the focus; limits and the trap for scripts", async ({
    page,
  }) => {
    await page.goto("/en/help/safety");
    await expect(page.getByText(/call your local emergency service first/)).toBeVisible();
    const plain = () => form(page).evaluate((el: HTMLFormElement) => (el.noValidate = true));
    await plain();
    await field(page, "email").fill("placeholder");
    await field(page, "message").fill(MESSAGE);
    await send(page);
    await expect(said(page)).toHaveText(/missing or not quite right/);
    await expect(field(page, "email")).toBeFocused();
    await expect(field(page, "email")).toHaveAttribute("aria-invalid", "true");
    await expect(field(page, "message")).toHaveValue(MESSAGE);
    expect(got).toHaveLength(0);
    // Three an hour for one address, whoever types it. The answer never says who that is.
    const email = someone();
    for (let n = 1; n <= 4; n += 1) {
      await fill(page, email);
      await send(page);
      if (n === 4) break;
      await page.getByTestId("help-sent").getByRole("link").click();
    }
    await expect(said(page)).toHaveText(/Too many requests/);
    await expect(field(page, "message")).toHaveValue(MESSAGE);
    expect(got).toHaveLength(3);
    // A script that fills every field gets the ordinary answer, and nothing is sent.
    await fill(page);
    await field(page, "website").evaluate((el: HTMLInputElement) => (el.value = "x"));
    await send(page);
    await expect(page.getByTestId("help-sent")).toBeVisible();
    expect(got).toHaveLength(3);
  });

  test("without JavaScript: sent, or everything typed is given back", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
    const page = await context.newPage();
    await page.goto("/ne/help/privacy");
    const plain = page.getByTestId("help-form");
    await plain.locator("[name=reason]").selectOption("correct");
    await plain.locator("[name=email]").fill(someone());
    await plain.locator("[name=message]").fill("Placeholder request");
    answer = 500;
    await plain.getByRole("button").click();
    await expect(page.getByTestId("help-message")).toHaveText(/पठाइएन/);
    await expect(plain.locator("[name=message]")).toHaveValue("Placeholder request");
    await expect(plain.locator("[name=reason]")).toHaveValue("correct");
    answer = 200;
    await plain.getByRole("button").click();
    await expect(page.getByTestId("help-sent")).toBeVisible();
    await context.close();
  });
});
