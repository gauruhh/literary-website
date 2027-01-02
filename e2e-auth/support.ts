import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import { msUntilNextStep, totp } from "../tests/support/totp";

/** Settings exported by the admin-auth workflow from the local Supabase stack. */
export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (run via .github/workflows/admin-auth.yml)`);
  return value;
}

export const supabaseUrl = () => env("NEXT_PUBLIC_SUPABASE_URL");
export const publishableKey = () => env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

/** Runs SQL on the LOCAL test database as `postgres` (the role the SQL Editor uses). */
export function sql(statement: string): string {
  const url = env("E2E_DB_URL");
  if (!/@(127\.0\.0\.1|localhost):54322\//.test(url)) {
    throw new Error("E2E_DB_URL must be the local Supabase database");
  }
  return execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-tAc", statement], {
    encoding: "utf8",
  }).trim();
}

export const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;

export type JwtClaims = {
  sub?: string;
  role?: string;
  aal?: string;
  user_role?: string;
  amr?: { method: string }[];
};

export function decodeJwt(token: string): JwtClaims {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Not a JWT");
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as JwtClaims;
}

/** Reads the access token from @supabase/ssr's (possibly chunked) session cookie. */
export async function accessTokenFromCookies(context: BrowserContext): Promise<string | null> {
  const chunks = (await context.cookies())
    .map((cookie) => ({ cookie, match: /^sb-.+-auth-token(?:\.(\d+))?$/.exec(cookie.name) }))
    .filter((entry) => entry.match)
    .sort((a, b) => Number(a.match![1] ?? 0) - Number(b.match![1] ?? 0))
    .map((entry) => entry.cookie.value);
  if (chunks.length === 0) return null;
  let raw = chunks.join("");
  if (raw.startsWith("base64-")) raw = Buffer.from(raw.slice(7), "base64url").toString("utf8");
  const session = JSON.parse(decodeURIComponent(raw)) as { access_token?: string };
  return session.access_token ?? null;
}

/** A password sign-in through the public Auth API (no browser), as any client could do. */
export async function passwordToken(email: string, password: string): Promise<string> {
  const response = await fetch(`${supabaseUrl()}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: publishableKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(`Password grant failed: ${response.status}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

/** Reads a table through the Data API with a given access token; RLS decides the rows. */
export async function restSelect(table: string, token: string): Promise<unknown[]> {
  const response = await fetch(`${supabaseUrl()}/rest/v1/${table}?select=*`, {
    headers: { apikey: publishableKey(), Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`${table}: HTTP ${response.status}`);
  return (await response.json()) as unknown[];
}

/*
 * State shared between spec files of one run (files run in order on one worker): the test
 * administrator's TOTP secret and the last 30-second step used, since codes are single-use.
 * The file is git-ignored and holds only the throw-away local test account's secret.
 */
const STATE_FILE = new URL("./.state.json", import.meta.url);

export type SharedState = { totpSecret: string; lastStep: number };

export function saveSharedState(state: SharedState): void {
  writeFileSync(STATE_FILE, JSON.stringify(state), { mode: 0o600 });
}

export function loadSharedState(): SharedState {
  try {
    return JSON.parse(readFileSync(STATE_FILE, "utf8")) as SharedState;
  } catch {
    throw new Error("Run admin-auth.spec.ts first: it enrols the test administrator's TOTP.");
  }
}

/** Signs the test administrator in with a fresh TOTP code (codes are single-use). */
export async function signInWithCode(page: Page) {
  const admin = { email: env("E2E_ADMIN_EMAIL"), password: env("E2E_ADMIN_PASSWORD") };

  await page.goto("/admin/login");
  await expect(page.locator("form[data-ready]")).toBeVisible();
  await page.getByLabel("Email address").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/mfa$/);
  // Worked out only now: on a slow run a code made before the first page would have expired.
  const state = loadSharedState();
  let now = Date.now();
  if (Math.floor(now / 30_000) <= state.lastStep) {
    await page.waitForTimeout(msUntilNextStep(now) + 1_000);
    now = Date.now();
  }
  saveSharedState({ ...state, lastStep: Math.floor(now / 30_000) });
  await page.getByLabel("6-digit code").fill(totp(state.totpSecret, now));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

export const adminNav = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true });

/**
 * Answers the Studio's question ("Move this work to Trash?") and returns what it said. Used
 * wherever an action must ask first, so a question that no longer appears fails the test.
 */
export async function answer(page: Page, yes = true): Promise<string> {
  const question = page.getByTestId("confirm-dialog");
  await expect(question).toBeVisible();
  const said = (await question.locator("h2, h2 + div").allInnerTexts()).slice(0, 2).join(" ");
  const no = question.getByRole("button").first();
  await (yes ? question.getByTestId("confirm-yes") : no).click();
  await expect(question).toHaveCount(0);
  return said;
}

/** Opens a tab of a work's or chapter's page ("Writing", "Chapters", "Details", …). */
export async function openTab(page: Page, name: string) {
  const tab = page.getByRole("tab", { name, exact: true });
  // Before the page's script is ready a press does nothing: press again until it is open.
  await expect(async () => {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 500 });
  }).toPass({ timeout: 20_000 });
}

/** Fills in and sends the open "New work" form; returns the new work's id. */
export async function createWork(
  page: Page,
  work: { kind: string; lang: string; title: string; slug: string },
) {
  // Next keeps the previous page (hidden) after client navigation, so match visible forms only.
  const form = page.locator("form.new-work[data-ready]:visible");
  await expect(form).toBeVisible();
  for (const [name, value] of Object.entries({ kind: work.kind, lang: work.lang })) {
    const radio = `input[name="${name}"][value="${value}"]`;
    await form.locator(`label:has(${radio})`).click();
    await expect(form.locator(radio)).toBeChecked();
  }
  await form.getByLabel("Title", { exact: true }).fill(work.title);
  await form.getByLabel("Web address").fill(work.slug);
  await form.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);
  return new URL(page.url()).pathname.split("/").pop()!;
}

/** Pastes plain text the way a browser does (a ClipboardEvent with text/plain). */
export async function pastePlainText(page: Page, text: string) {
  await page.locator(".literary-editor-content").evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, text);
}

/** The local stack's mailbox (Mailpit, supabase/config.jsonc). */
const MAILPIT = "http://127.0.0.1:54324";
type MailSummary = { ID: string; Created: string; To: { Address: string }[] };

/** The newest email to `address` that arrived after `since`, waiting for it if needed. */
export async function emailLink(address: string, since: number, type: "signup" | "recovery") {
  let link: string | null = null;
  await expect
    .poll(
      async () => {
        const search = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`,
        );
        if (!search.ok) return null;
        const { messages } = (await search.json()) as { messages: MailSummary[] };
        const fresh = messages.filter((message) => Date.parse(message.Created) >= since - 1000);
        for (const message of fresh) {
          const body = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as {
            HTML: string;
          };
          const href = /href="([^"]*\/auth\/confirm\?[^"]*)"/.exec(body.HTML)?.[1];
          if (href && href.includes(`type=${type}`)) {
            link = href.replaceAll("&amp;", "&");
            return link;
          }
        }
        return null;
      },
      { timeout: 30_000, message: `no ${type} email for ${address}` },
    )
    .not.toBeNull();
  return link as unknown as string;
}
