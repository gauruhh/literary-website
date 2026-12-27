import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The contact page (branding, 2026-12-28), against a mail capture on this computer: nothing is
 * ever sent anywhere. The site under test is built with made-up CONTACT_* settings that point to
 * it (playwright.config.ts, ci.yml). Sending runs in one browser, one test after the other,
 * because the capture and the site's own limits are shared.
 */
const PORT = 54_999;
const RECIPIENT = "author@example.org";
type Captured = { headers: Record<string, unknown>; body: Record<string, unknown> };

const form = (page: Page) => page.locator("form[data-testid=contact-form][data-ready]");
const said = (page: Page) => page.getByTestId("contact-message");
/** A new address for every test and every retry: the limits count by address. */
const address = (name: string) => `${name}-${Date.now().toString(36)}@example.org`;
const MESSAGE =
  "Placeholder message.\n\n  Second line, kept as it was written: “नमस्ते” & <b>no markup</b>.";

async function write(page: Page, email: string, message = MESSAGE) {
  await form(page).getByLabel("Your name").fill("Placeholder Reader");
  await form(page).getByLabel("Your email address").fill(email);
  await form(page).getByLabel("Message").fill(message);
}
const send = (page: Page) => form(page).getByRole("button", { name: "Send message" }).click();

test("the form can be used by keyboard and screen reader, in both languages", async ({ page }) => {
  for (const [locale, names, button] of [
    ["en", ["Your name", "Your email address", "Message"], "Send message"],
    ["ne", ["तपाईंको नाम", "तपाईंको इमेल ठेगाना", "सन्देश"], "सन्देश पठाउनुहोस्"],
  ] as const) {
    await page.goto(`/${locale}/contact`);
    await expect(form(page)).toBeVisible();
    for (const name of names)
      await expect(form(page).getByLabel(name, { exact: true })).toBeEnabled();
    await form(page).getByLabel(names[0], { exact: true }).focus();
    // The trap for scripts is never reached.
    for (const next of [
      form(page).getByLabel(names[1], { exact: true }),
      form(page).getByLabel(names[2], { exact: true }),
    ]) {
      await page.keyboard.press("Tab");
      await expect(next).toBeFocused();
    }
    await expect(form(page).getByRole("button", { name: button })).toBeEnabled();
    // The private address, the provider and the key are nowhere in what the browser gets.
    const html = await page.content();
    for (const secret of [RECIPIENT, String(PORT), "placeholder-not-a-key", "@gmail"]) {
      expect(html).not.toContain(secret);
    }
  }
});

test.describe("sending", () => {
  test.describe.configure({ mode: "serial" });
  let server: Server;
  let got: Captured[] = [];
  /** What the capture answers: accepted, refused, or nothing at all. */
  let answer: number | "drop" = 200;

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop-chromium") return;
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
  test.afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });
  test.beforeEach(async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-chromium", "one capture, one browser");
    got = [];
    answer = 200;
    await page.goto("/en/contact");
    await expect(form(page)).toBeVisible();
  });

  test("a message reaches the author's address only, with the reader's to answer to", async ({
    page,
  }) => {
    const email = address("sent");
    await write(page, email);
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
    // Exactly as written, line breaks and all.
    expect(String(body.text).endsWith(MESSAGE)).toBe(true);
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(scan.violations.map((v) => v.id)).toEqual([]);
    // Another message starts with an empty form.
    await done.getByRole("link", { name: "Write another message" }).click();
    await expect(form(page).getByLabel("Message")).toHaveValue("");
  });

  test("refused or lost: it says so, keeps every word, and the retry is the same message", async ({
    page,
  }) => {
    await write(page, address("retry"));
    for (const problem of [500, "drop"] as const) {
      answer = problem;
      await send(page);
      await expect(said(page)).toHaveText(/could not be sent/);
      await expect(page.getByTestId("contact-sent")).toHaveCount(0);
      await expect(form(page).getByLabel("Your name")).toHaveValue("Placeholder Reader");
      await expect(form(page).getByLabel("Message")).toHaveValue(MESSAGE);
    }
    answer = 200;
    await send(page);
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    // The provider can tell that these are one message (Idempotency-Key).
    expect(got).toHaveLength(3);
    expect(new Set(got.map(({ headers }) => headers["idempotency-key"])).size).toBe(1);
  });

  test("offline nothing is sent and nothing is lost", async ({ page, context }) => {
    await write(page, address("offline"));
    await context.setOffline(true);
    await send(page);
    await expect(said(page)).toHaveText(/You are offline/);
    await expect(form(page).getByLabel("Message")).toHaveValue(MESSAGE);
    await context.setOffline(false);
    expect(got).toHaveLength(0);
    await send(page);
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    expect(got).toHaveLength(1);
  });

  test("what is missing is marked and gets the focus; nothing is sent", async ({ page }) => {
    // Past the browser's own checks, like a script would.
    await form(page).evaluate((el: HTMLFormElement) => (el.noValidate = true));
    await write(page, "not an address", "   ");
    await send(page);
    await expect(said(page)).toHaveText("Please check the marked fields.");
    await expect(form(page).getByLabel("Your email address")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(form(page).getByLabel("Your email address")).toBeFocused();
    await expect(form(page).getByLabel("Message")).toHaveAttribute("aria-invalid", "true");
    await expect(form(page).getByLabel("Your name")).not.toHaveAttribute("aria-invalid", "true");
    expect(got).toHaveLength(0);
  });

  test("a script that fills the hidden field sends nothing", async ({ page }) => {
    await write(page, address("script"));
    await form(page)
      .locator('input[name="website"]')
      .evaluate((el: HTMLInputElement) => (el.value = "https://example.org"));
    await send(page);
    await expect(page.getByTestId("contact-sent")).toBeVisible();
    expect(got).toHaveLength(0);
  });

  test("one address can send five messages in an hour, then has to wait", async ({ page }) => {
    const email = address("often");
    for (let n = 1; n <= 6; n += 1) {
      await write(page, email, `Placeholder message ${n}`);
      await send(page);
      if (n === 6) break;
      await page.getByRole("link", { name: "Write another message" }).click();
    }
    await expect(said(page)).toHaveText(/Several messages were sent just now/);
    await expect(form(page).getByLabel("Message")).toHaveValue("Placeholder message 6");
    expect(got).toHaveLength(5);
  });

  test("without JavaScript: sent, or everything typed is given back", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/en/contact");
    const plain = page.getByTestId("contact-form");
    await plain.getByLabel("Your name").fill("Placeholder Reader");
    await plain.getByLabel("Your email address").fill(address("plain"));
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
