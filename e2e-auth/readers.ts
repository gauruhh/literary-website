import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * Fabricated readers, a mail capture and the regular jobs for the journeys of 2026-12-28 (notices,
 * moderation, help, policies). Everything on the LOCAL stack; no email leaves this computer.
 */
const run = Date.now();
let people = 0;

export type Person = {
  id: string;
  email: string;
  name: string;
  context: BrowserContext;
  page: Page;
};

/** A confirmed reader, already signed in (the forms themselves: reader-account.spec.ts). */
/**
 * `age: false`: made straight at the login service, around the registration page and its box.
 */
export async function newReader(
  browser: Browser,
  name = "Placeholder Reader",
  { age = true, password = `Placeholder${run % 1000}Aa` } = {},
): Promise<Person> {
  const email = `e2e-people-${test.info().project.name}-${run}-${(people += 1)}@example.com`;
  const auth = (path: string, body: object) =>
    fetch(`${supabaseUrl()}/auth/v1/${path}`, {
      method: "POST",
      headers: { apikey: publishableKey(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const made = await auth("signup", {
    email,
    password,
    data: { display_name: name, ...(age ? { age_declared: 13 } : {}) },
  });
  expect(made.ok).toBe(true);
  const id = sql(
    `update auth.users set email_confirmed_at = now() where email = ${quote(email)} returning id`,
  ).split("\n")[0]!;
  // The language of the emails; Nepali unless the reader chose English.
  sql(`update public.profile_settings set preferred_locale = 'en' where user_id = ${quote(id)}`);
  const context = await browser.newContext({ storageState: ANSWERED });
  const session = await (await auth("token?grant_type=password", { email, password })).json();
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const parts = value.match(/.{1,3000}/g)!;
  await context.addCookies(
    parts.map((part, index) => ({
      name: `sb-127-auth-token${parts.length > 1 ? `.${index}` : ""}`,
      value: part,
      url: base(),
      expires: Math.floor(Date.now() / 1000) + 86_400,
    })),
  );
  return { id, email, name, context, page: await context.newPage() };
}
export const base = () => `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;

export type Mail = { to: string[]; subject: string; html: string; text: string; headers?: object };

/** Takes every email the site sends (CONTACT_API_URL in admin-auth.yml). */
export class MailCapture {
  got: Mail[] = [];
  /** What the provider answers. */
  status = 200;
  private server: Server | undefined;
  async start() {
    this.server = createServer((request, response) => {
      let text = "";
      request.on("data", (chunk) => (text += chunk));
      request.on("end", () => {
        if (this.status === 200) this.got.push(JSON.parse(text) as Mail);
        response.statusCode = this.status;
        response.end("{}");
      });
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(54_999, "127.0.0.1", resolve);
    });
  }
  stop() {
    this.server?.close();
    this.server?.closeAllConnections();
  }
  to = (address: string) => this.got.filter((mail) => mail.to.includes(address));
  /** The next email to an address whose subject fits. */
  async next(address: string, subject: RegExp): Promise<Mail> {
    const find = () => this.to(address).find((mail) => subject.test(mail.subject));
    await expect
      .poll(find, { timeout: 20_000, message: `no email ${subject} for ${address}` })
      .toBeTruthy();
    return find()!;
  }
}

/** What the scheduler does every minute. */
export async function runJobs() {
  const answer = await fetch(`${base()}/api/jobs`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.JOBS_SECRET}` },
  });
  // The answer holds numbers and states only; it says which part went wrong.
  const said = await answer.text();
  expect(answer.status, said).toBe(200);
  return JSON.parse(said) as { mail: { sent: number } | null };
}

/** Accessibility of the page as it stands; not in Firefox (open findings 7, 12 and 13). */
export async function scan(page: Page) {
  if (test.info().project.name === "firefox") return;
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
}

/** Nothing sticks out sideways on a small phone. */
export async function fits(page: Page) {
  const size = page.viewportSize()!;
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `${page.url()} at ${width}`,
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize(size);
}

/** A published placeholder essay with comments, made straight in the database. */
export function newWork(name: string) {
  const slug = `e2e-${name}-${test.info().project.name}-${run}`;
  const title = `Placeholder ${name} ${run}`;
  const doc = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Placeholder text (fabricated)." }] },
    ],
  });
  const id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, published_doc, published_version, published_at, comments_enabled)
                values ('essay', 'published', ${quote(slug)}, 'en', ${quote(title)}, ${quote(doc)}::jsonb, 1, now(), true) returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(title)}, ${quote(doc)}::jsonb from w)
     select id from w`,
  );
  return { id, slug, title };
}
