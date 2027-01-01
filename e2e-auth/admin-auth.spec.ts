import { expect, test, type Page } from "@playwright/test";
import { msUntilNextStep, totp } from "../tests/support/totp";
import {
  accessTokenFromCookies,
  answer,
  decodeJwt,
  env,
  passwordToken,
  quote,
  restSelect,
  saveSharedState,
  sql,
} from "./support";

/**
 * Phase 3 milestone 1 against a real (local) Supabase Auth + Postgres (OI-25, ST-04, ST-08):
 * the access-token hook's claims, TOTP enrolment and step-up, MFA enforcement in RLS with real
 * tokens, sign-out, and immediate revocation of the admin role.
 */

const admin = { email: env("E2E_ADMIN_EMAIL"), password: env("E2E_ADMIN_PASSWORD") };
const reader = { email: env("E2E_READER_EMAIL"), password: env("E2E_READER_PASSWORD") };
let totpSecret = "";

test.describe.configure({ mode: "serial" });

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto("/admin/login");
  await expect(page.locator("form[data-ready]")).toBeVisible();
  await page.getByLabel("Email address").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** A code from a 30-second step that has not been used yet (codes are single-use). */
async function freshCode(page: Page, lastStep: { value: number }): Promise<string> {
  let now = Date.now();
  if (Math.floor(now / 30_000) <= lastStep.value) {
    await page.waitForTimeout(msUntilNextStep(now) + 1_000);
    now = Date.now();
  }
  lastStep.value = Math.floor(now / 30_000);
  saveSharedState({ totpSecret, lastStep: lastStep.value });
  return totp(totpSecret, now);
}

const usedStep = { value: 0 };

test("a reader's token carries no admin claim, and readers cannot sign in to the admin area", async ({
  page,
  context,
}) => {
  const claims = decodeJwt(await passwordToken(reader.email, reader.password));
  expect(claims.role).toBe("authenticated");
  expect(claims.user_role).toBeUndefined();

  await signIn(page, reader);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/^Sign-in failed\./);
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(await accessTokenFromCookies(context)).toBeNull(); // the session was not kept

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("first sign-in: aal1 is held at MFA set-up and has no admin rights in the database", async ({
  page,
  context,
}) => {
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin\/mfa$/);
  await expect(
    page.getByRole("heading", { name: "Set up two-factor authentication" }),
  ).toBeVisible();

  const token = await accessTokenFromCookies(context);
  expect(token).not.toBeNull();
  const claims = decodeJwt(token!);
  expect(claims.aal).toBe("aal1");
  expect(claims.user_role).toBe("admin"); // from public.custom_access_token_hook

  // The claim alone grants nothing: RLS needs aal2 (ST-04 with a real token).
  expect(await restSelect("audit_log", token!)).toEqual([]);
  expect(await restSelect("user_roles", token!)).toEqual([]);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/mfa$/);
});

test("TOTP enrolment upgrades the session to aal2 and opens the admin area", async ({
  page,
  context,
}) => {
  // The dashboard lists the newest entries, and earlier files leave many: this one is written now.
  sql("delete from public.user_roles where role = 'admin'");
  sql(`insert into public.user_roles (user_id, role)
       select id, 'admin' from auth.users where email = ${quote(admin.email)}`);
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin\/mfa$/);
  await page.getByRole("button", { name: "Set up authenticator" }).click();
  const secret = page.getByTestId("totp-secret");
  await expect(secret).toBeVisible();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  totpSecret = (await secret.textContent())!.trim();

  await page.getByLabel("6-digit code").fill(await freshCode(page, usedStep));
  await page.getByRole("button", { name: "Verify and finish" }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page).toHaveTitle("Dashboard · Author studio · Gauruh");
  await expect(page.getByTestId("session-aal")).toHaveText(/aal2/);
  await expect(page.getByTestId("session-role-claim")).toHaveText("admin");
  await expect(page.getByTestId("session-amr")).toContainText("totp");
  await expect(page.getByTestId("audit-log")).toContainText("role.insert");

  const token = (await accessTokenFromCookies(context))!;
  const claims = decodeJwt(token);
  expect(claims.aal).toBe("aal2");
  expect(claims.user_role).toBe("admin");
  expect((await restSelect("audit_log", token)).length).toBeGreaterThan(0);
  expect(await restSelect("user_roles", token)).toHaveLength(1);
});

test("signing out ends the session", async ({ page, context }) => {
  await signIn(page, admin);
  await page.getByLabel("6-digit code").fill(await freshCode(page, usedStep));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // Signing out asks first: it makes unsaved writing on other devices unrecoverable (OI-43 R1).
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  expect(await answer(page)).toContain("other devices");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(await accessTokenFromCookies(context)).toBeNull();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("later sign-ins ask for a code, reject a wrong one, and accept the right one", async ({
  page,
}) => {
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin\/mfa$/);
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  // Enrolment is not offered again once a factor is verified.
  await expect(page.getByRole("button", { name: "Set up authenticator" })).toHaveCount(0);

  const right = await freshCode(page, usedStep);
  const wrong = right === "000000" ? "111111" : "000000";
  await page.getByLabel("6-digit code").fill(wrong);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/didn't work/);
  await expect(page).toHaveURL(/\/admin\/mfa$/);

  await page.getByLabel("6-digit code").fill(right);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test("revoking the role takes effect at once, even while the old token is still valid", async ({
  page,
  context,
}) => {
  await signIn(page, admin);
  await page.getByLabel("6-digit code").fill(await freshCode(page, usedStep));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const token = (await accessTokenFromCookies(context))!;
  expect(decodeJwt(token).user_role).toBe("admin");

  const email = quote(admin.email);
  sql(
    `delete from public.user_roles where user_id = (select id from auth.users where email = ${email})`,
  );
  try {
    // The token still says "admin", but the database no longer agrees.
    expect(await restSelect("audit_log", token)).toEqual([]);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByText("This account doesn't have administrator access.")).toBeVisible();
  } finally {
    sql(
      `insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = ${email} on conflict (user_id) do update set role = excluded.role`,
    );
  }
});
