import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { newReader } from "./readers";
import { answer, publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * The reader's account after the owner's approved mockup (2026-12-26), on the LOCAL stack with
 * fabricated readers, pictures and works only. Phones: one way in and focused pages behind it;
 * wide screens: the accepted layout. A name and picture change only when they are saved, and
 * nothing entered is lost by a failure or by leaving without being asked.
 *
 * The page scans run in Chromium and WebKit; Firefox runs every other check here (its crash while
 * scanning account pages is finding 7, tested and reported by reader-account.spec.ts).
 */
test.setTimeout(150_000);

const run = Date.now();
const PASSWORD = `Placeholder${run % 1000}Aa`;
const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1440];
const PAGES = [
  "",
  "/profile",
  "/preferences",
  "/notifications",
  "/protected-works",
  "/support",
  "/security",
  "/privacy",
  "/delete",
];
const PHONE = { width: 390, height: 844 };
const guarded = { id: "", slug: `e2e-account-${run}`, title: `Placeholder guarded story ${run}` };
const CHAPTER = `Placeholder locked chapter ${run}`;
let people = 0;

const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
const picture = (color: string) =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: color } })
    .png()
    .toBuffer()
    .then((buffer) => ({ name: "placeholder.png", mimeType: "image/png", buffer }));

test.beforeAll(() => {
  guarded.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values ('story', 'published', ${quote(guarded.slug)}, 'en', ${quote(guarded.title)}, 'Placeholder description (fabricated).',
                        ${quote(doc("Placeholder text (fabricated)."))}::jsonb, 1, now() - interval '3 seconds', 'protected')
                returning id),
          d as (insert into public.work_drafts (work_id, title) select id, ${quote(guarded.title)} from w)
     select id from w`,
  );
  sql(
    `insert into public.work_sections (work_id, position, slug, status, title, published_doc, published_at)
     select ${quote(guarded.id)}, n, 'c-' || n, 'published', ${quote(CHAPTER)} || ' ' || n, ${quote(doc("Placeholder text (fabricated)."))}::jsonb, now()
     from generate_series(1, 2) n`,
  );
  newKey();
});

test.afterAll(() => {
  if (guarded.id) sql(`delete from public.works where id = ${quote(guarded.id)}`);
  sql(`delete from auth.users where email like ${quote(`e2e-account-${run}-%@example.com`)}`);
});

/** The work's key set anew: every earlier access ends. */
function newKey() {
  sql(
    `insert into private.work_access_keys (work_id, key_hash, key_version)
     values (${quote(guarded.id)}, extensions.crypt('Bd3-clay-window-27', extensions.gen_salt('bf', 12)), 1)
     on conflict (work_id) do update set key_version = private.work_access_keys.key_version + 1`,
  );
}

/** A confirmed reader, signed in, in a window of their own. */
async function reader(
  browser: Browser,
  { locale = "en" as "en" | "ne", name = "Placeholder reader", ...context } = {} as {
    locale?: "en" | "ne";
    name?: string;
  } & Parameters<Browser["newContext"]>[0],
) {
  const email = `e2e-account-${run}-${(people += 1)}@example.com`;
  const response = await fetch(`${supabaseUrl()}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: publishableKey(), "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      data: { display_name: name, age_declared: 13 },
    }),
  });
  expect(response.ok).toBe(true);
  sql(`update auth.users set email_confirmed_at = now() where email = ${quote(email)}`);
  if (locale === "en")
    sql(
      `update public.profile_settings set preferred_locale = 'en'
       where user_id = (select id from auth.users where email = ${quote(email)})`,
    );
  const window = await browser.newContext({ viewport: PHONE, ...context });
  const page = await window.newPage();
  await page.goto(`/${locale}/account/sign-in`);
  const form = page.locator("form").filter({ has: page.locator('input[name="email"]') });
  if (context.javaScriptEnabled !== false) await expect(form).toHaveAttribute("data-ready", "");
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(PASSWORD);
  await form.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/account$`));
  return { page, email, close: () => window.close() };
}

// The router keeps the page left behind, hidden, so everything asks for what can be seen.
const editor = (page: Page) =>
  page.locator('[data-testid="profile-form"][data-ready]').filter({ visible: true });
const nameField = (page: Page) => editor(page).getByLabel("Display name");
const said = (page: Page) => editor(page).getByTestId("profile-message");
const save = (page: Page) => editor(page).getByRole("button", { name: "Save changes" }).click();
const back = (page: Page) => page.getByTestId("account-back").filter({ visible: true });
const hubName = (page: Page) => page.locator(".account-who strong").filter({ visible: true });

/** The colour in the middle of a picture that has arrived, as "r,g,b"; "" before it has. */
const colour = (page: Page, selector: string) =>
  page
    .locator(selector)
    .filter({ visible: true })
    .first()
    .evaluate((img: HTMLImageElement) => {
      if (!img.complete || !img.naturalWidth) return "";
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d")!;
      context.drawImage(img, 0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
        .map((part) => (part > 128 ? 1 : 0))
        .join(",");
    });
const RED = "1,0,0";
const BLUE = "0,0,1";

async function scan(page: Page, where: string) {
  if (test.info().project.name === "firefox") return;
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${where}: ${v.id} ${v.nodes.length}`)).toEqual([]);
}

test("phones: the account leads to every section and back; nothing is repeated above them", async ({
  browser,
}) => {
  const { page, email, close } = await reader(browser);
  const rows = page.locator(".account-nav a").filter({ visible: true });
  await expect(rows).toHaveText([
    "Preferences",
    "Notifications",
    "Protected works",
    "Support requests",
    "Security",
    "Privacy",
  ]);
  await expect(hubName(page)).toHaveText("Placeholder reader");
  // The way in shows no form and no address.
  await expect(editor(page)).toHaveCount(0);
  await expect(page.getByText(email).filter({ visible: true })).toHaveCount(0);

  const column = (await page.locator(".account-nav").boundingBox())!;
  for (const row of await rows.all()) {
    const box = (await row.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(box.width - column.width)).toBeLessThan(1);
  }
  const leave = page.getByRole("button", { name: "Sign out" });
  expect((await leave.boundingBox())!.y).toBeGreaterThan(column.y + column.height);

  for (const [name, path] of [
    ["Preferences", "preferences"],
    ["Notifications", "notifications"],
    ["Protected works", "protected-works"],
    ["Support requests", "support"],
    ["Security", "security"],
    ["Privacy", "privacy"],
    ["Edit profile", "profile"],
  ] as const) {
    // Pressed at the far end of the row: all of it leads on.
    const way = page.getByRole("link", { name, exact: true }).filter({ visible: true });
    const box = (await way.boundingBox())!;
    await way.click({ position: { x: box.width - 6, y: box.height / 2 } });
    await expect(page).toHaveURL(new RegExp(`/en/account/${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(page.locator(".account-nav").filter({ visible: true })).toHaveCount(0);
    await expect(leave.filter({ visible: true })).toHaveCount(0);
    // Its own way back, and the browser's.
    await expect(back(page)).toHaveAccessibleName("Back to account");
    if (path === "security") await page.goBack();
    else await back(page).click();
    await expect(page).toHaveURL(/\/en\/account$/);
    await expect(rows.first()).toBeVisible();
  }
  // Every address still opens by itself.
  await page.goto("/en/account/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Profile visibility",
    "Your data",
    "Terms acceptance history",
    "Delete account",
  ]);
  // The heading has the warning colour of the button below it.
  const colours = await page
    .locator(".account-part h2[data-danger], [data-testid=delete-open]")
    .evaluateAll((all) => all.map((el) => getComputedStyle(el).color));
  expect(colours).toHaveLength(2);
  expect(new Set(colours).size).toBe(1);
  await close();
});

for (const locale of ["en", "ne"] as const) {
  test(`every width, both themes (${locale}): nothing sticks out, targets are large enough, scans are clean`, async ({
    browser,
  }) => {
    const { page, email, close } = await reader(browser, {
      locale,
      // Sixty characters without a space, the longest a name can be.
      name: locale === "en" ? "Placeholdername".repeat(4) : "नमुनापाठकनाम".repeat(5).slice(0, 60),
    });
    sql(
      `insert into private.work_access_grants (work_id, user_id, key_version)
       select ${quote(guarded.id)}, u.id, k.key_version from auth.users u, private.work_access_keys k
       where u.email = ${quote(email)} and k.work_id = ${quote(guarded.id)}`,
    );
    const problems: string[] = [];
    page.on("console", (entry) => {
      if (entry.type() === "error" || /hydrat/i.test(entry.text())) problems.push(entry.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    for (const path of PAGES) {
      await page.goto(`/${locale}/account${path}`);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 844 });
        const found = await page.evaluate(() => {
          const shown = (el: Element) => el.checkVisibility() && el.getClientRects().length > 0;
          const own = [...document.querySelectorAll(".account :is(a, button, summary, input)")];
          return {
            wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            headings: [...document.querySelectorAll("h1")].filter(shown).length,
            // The letter of every heading, and its weight: semi-bold on the reader's own pages below
            // the wide layout (owner, 2026-12-30), normal from there on.
            heavy: [...document.querySelectorAll("#content :is(h1, h2, h3)")]
              .filter(shown)
              .filter((el) => {
                const { fontWeight, fontFamily } = getComputedStyle(el);
                const weight = matchMedia("(max-width: 63.99rem)").matches ? "600" : "400";
                return fontWeight !== weight || !/^"?Gelasio/.test(fontFamily);
              })
              .map((el) => el.textContent),
            small: own
              .filter((el) => shown(el) && !el.matches("[type=radio], [type=file]"))
              .map((el) => ({ name: el.textContent || el.id, box: el.getBoundingClientRect() }))
              .filter(({ box }) => box.height < 24 || box.width < 24)
              .map(({ name }) => name),
          };
        });
        expect(found, `${path || "/"} at ${width} px`).toEqual({
          wide: 0,
          headings: 1,
          heavy: [],
          small: [],
        });
      }
      for (const [width, colorScheme] of [
        [390, "light"],
        [390, "dark"],
        [1440, "light"],
      ] as const) {
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ colorScheme });
        await page.reload();
        await scan(page, `${path || "/"} ${width} ${colorScheme}`);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
    // WebKit reports each prefetch that a reload cuts short; nothing else may be said.
    expect(
      problems.filter((text) => !/\?_rsc=\S+ due to access control checks\.$/.test(text)),
    ).toEqual([]);
    await close();
  });
}

test("a picture and a name change only when saved, then everywhere at once", async ({
  browser,
}) => {
  const { page, close } = await reader(browser);
  await page.getByRole("link", { name: "Change picture" }).click();
  await expect(page).toHaveURL(/\/en\/account\/profile$/);
  const file = editor(page).locator('input[name="avatar"]');
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });

  // Chosen: shown, not sent. Undone, then chosen again and cancelled with a new name.
  await expect(editor(page).getByText("Add a picture")).toBeVisible();
  await file.setInputFiles(await picture("#e01010"));
  await expect.poll(() => colour(page, '[data-testid="avatar-preview"] img')).toBe(RED);
  await expect(said(page)).toContainText("location or camera details");
  await editor(page).getByRole("button", { name: "Undo" }).click();
  await expect(editor(page).getByTestId("avatar-initial")).toBeVisible();
  await file.setInputFiles(await picture("#e01010"));
  await expect(editor(page).getByTestId("avatar-preview")).toBeVisible();
  await nameField(page).fill("Not kept (fabricated)");
  await editor(page).getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/en\/account$/);
  await expect(hubName(page)).toHaveText("Placeholder reader");
  await page.getByRole("link", { name: "Edit profile" }).click();
  await expect(nameField(page)).toHaveValue("Placeholder reader");
  await expect(editor(page).getByTestId("avatar-initial")).toBeVisible();
  expect(posts).toEqual([]);

  // Saved together, with one request however often the button is pressed.
  await nameField(page).fill("Renamed reader (fabricated)");
  await file.setInputFiles(await picture("#e01010"));
  await expect(editor(page).getByTestId("avatar-preview")).toBeVisible();
  await editor(page)
    .getByRole("button", { name: "Save changes" })
    .evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
      button.click();
    });
  await expect(said(page)).toHaveText("Saved.");
  expect(posts).toHaveLength(1);
  const HEADER = '[data-testid="account-link"] img';
  await expect.poll(() => colour(page, HEADER)).toBe(RED);
  await back(page).click();
  await expect(hubName(page)).toHaveText("Renamed reader (fabricated)");
  await expect.poll(() => colour(page, ".account-picture img")).toBe(RED);

  // Replaced: the account's page, kept by the router with the old picture, shows the new one.
  await page.getByRole("link", { name: "Edit profile" }).click();
  await file
    .filter({ visible: true })
    .or(file)
    .first()
    .setInputFiles(await picture("#1010e0"));
  await expect.poll(() => colour(page, '[data-testid="avatar-preview"] img')).toBe(BLUE);
  await save(page);
  await expect(said(page)).toHaveText("Saved.");
  await expect.poll(() => colour(page, '[data-testid="avatar-image"] img')).toBe(BLUE);
  await expect.poll(() => colour(page, HEADER)).toBe(BLUE);
  await back(page).click();
  await expect.poll(() => colour(page, ".account-picture img")).toBe(BLUE);
  await page.reload();
  await expect.poll(() => colour(page, ".account-picture img")).toBe(BLUE);

  // Removing asks; the safe answer keeps it, and the keyboard is back where it was.
  await page.getByRole("link", { name: "Edit profile" }).click();
  const remove = editor(page).getByRole("button", { name: "Remove", exact: true });
  await remove.press("Enter");
  expect(await answer(page, false)).toContain("Remove your picture?");
  await expect(remove).toBeFocused();
  await expect(editor(page).getByTestId("avatar-image")).toBeVisible();
  await remove.click();
  await answer(page);
  await expect(said(page)).toHaveText("Picture removed.");
  await expect(editor(page).getByTestId("avatar-initial")).toBeVisible();
  await expect(page.locator(HEADER)).toHaveCount(0);
  await back(page).click();
  await expect(page.locator(".account-picture img")).toHaveCount(0);
  await close();
});

test("a refused, failed or offline save keeps the name and the picture as entered", async ({
  browser,
}) => {
  const { page, close } = await reader(browser);
  await page.goto("/en/account/profile");
  const file = editor(page).locator('input[name="avatar"]');
  await file.setInputFiles({
    name: "not-a-picture.png",
    mimeType: "image/png",
    buffer: Buffer.from("text"),
  });
  await expect(said(page)).toHaveText(/could not be used/);

  await nameField(page).fill("Kept reader (fabricated)");
  await file.setInputFiles(await picture("#1010e0"));
  await expect(editor(page).getByTestId("avatar-preview")).toBeVisible();
  const kept = async () => {
    await expect(nameField(page)).toHaveValue("Kept reader (fabricated)");
    await expect(editor(page).getByTestId("avatar-preview")).toBeVisible();
  };
  await page.context().setOffline(true);
  await save(page);
  await expect(said(page)).toContainText("offline");
  await kept();
  await page.context().setOffline(false);

  await page.route("**/account/profile", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await save(page);
  await expect(said(page)).toHaveText(/did not work/);
  await kept();
  await page.unroute("**/account/profile");

  await nameField(page).fill("   ");
  await save(page);
  await expect(said(page)).toHaveText(/Check the highlighted/);
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(editor(page).getByTestId("avatar-preview")).toBeVisible();

  await nameField(page).fill("Kept reader (fabricated)");
  await save(page);
  await expect(said(page)).toHaveText("Saved.");
  await page.reload();
  await expect(nameField(page)).toHaveValue("Kept reader (fabricated)");
  await expect(editor(page).getByTestId("avatar-image")).toBeVisible();
  await close();
});

test("leaving with unsaved changes asks first; the browser's Back keeps them", async ({
  browser,
}) => {
  const { page, close } = await reader(browser);
  await page.getByRole("link", { name: "Edit profile" }).click();
  // Nothing changed: nothing is asked.
  await back(page).click();
  await expect(page).toHaveURL(/\/en\/account$/);
  await page.getByRole("link", { name: "Edit profile" }).click();
  await nameField(page).fill("Half written (fabricated)");
  await back(page).click();
  expect(await answer(page, false)).toContain("Leave without saving?");
  await expect(page).toHaveURL(/\/profile$/);
  await expect(nameField(page)).toHaveValue("Half written (fabricated)");

  await page.goBack();
  await expect(hubName(page)).toHaveText("Placeholder reader");
  await page.goForward();
  await expect(nameField(page)).toHaveValue("Half written (fabricated)");

  await back(page).click();
  await answer(page);
  await expect(page).toHaveURL(/\/en\/account$/);
  await page.getByRole("link", { name: "Edit profile" }).click();
  await expect(nameField(page)).toHaveValue("Placeholder reader");
  await close();
});

test("the keyboard reaches the picture and the name; without script the name can be saved", async ({
  browser,
}) => {
  const { page, close } = await reader(browser);
  await page.goto("/en/account/profile");
  await expect(editor(page)).toBeVisible();
  const file = editor(page).locator('input[name="avatar"]');
  await file.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(file).toBeFocused();
  expect(
    await page.locator(".file-button").evaluate((el) => getComputedStyle(el).outlineStyle),
  ).toBe("solid");
  await expect(file).toHaveAccessibleName("Add a picture");
  await expect(file).toHaveAccessibleDescription("JPEG, PNG or WebP");
  const chooser = page.waitForEvent("filechooser");
  await page.locator(".file-button").click();
  await chooser;
  await close();

  const plain = await reader(browser, { javaScriptEnabled: false });
  await plain.page.goto("/en/account/profile");
  await plain.page.getByLabel("Display name").fill("Plain reader (fabricated)");
  await Promise.all([
    plain.page.waitForEvent("domcontentloaded"),
    plain.page.getByRole("button", { name: "Save changes" }).click(),
  ]);
  await expect(plain.page.getByLabel("Display name")).toHaveValue("Plain reader (fabricated)");
  // The framework gives no form on these streamed pages its answer back without script (OI-S8);
  // the page itself shows that the name was saved.
  await expect
    .poll(async () => {
      await plain.page.goto("/en/account");
      return hubName(plain.page).innerText();
    })
    .toBe("Plain reader (fabricated)");
  await plain.close();
});

test("after signing in the keyboard goes on from the top of the page (OI-S28)", async ({
  browser,
  browserName,
}) => {
  const person = await newReader(browser, "Placeholder Keyboard", { password: PASSWORD });
  await person.context.close();
  // From the English page, and from the Nepali one into this reader's own language, English.
  for (const from of ["en", "ne"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`/${from}/account/sign-in?next=/${from}/account/preferences`);
    const form = page.locator("form[data-ready]").filter({ visible: true });
    await form.locator('input[name="email"]').fill(person.email);
    await form.locator('input[name="password"]').focus();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Enter");
    // The whole address: the sign-in page's own one ends the same way.
    await expect(page).toHaveURL("/en/account/preferences", { timeout: 20_000 });
    await expect(page.getByTestId("preferences-form").filter({ visible: true })).toBeVisible();
    // Safari's own setting decides which elements Tab reaches; Alt+Tab there reaches all of them.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    expect(
      await page.evaluate(() => {
        const now = document.activeElement;
        return now?.closest("header") ? "header" : now?.getAttribute("href");
      }),
      `the first Tab after signing in from /${from}`,
    ).toMatch(/^(header|#content)$/);
    await context.close();
  }
  sql(`delete from auth.users where id = ${quote(person.id)}`);
});

test("preferences: plain words, and saving is said aloud, also when the language changes", async ({
  browser,
}) => {
  const { page, close } = await reader(browser);
  await page.goto("/en/account/preferences");
  const form = page
    .locator('[data-testid="preferences-form"][data-ready]')
    .filter({ visible: true });
  await expect(form.getByRole("group", { name: "Language", exact: true })).toBeVisible();
  await expect(form.getByRole("radio", { name: "System default" })).toBeChecked();
  const said = form.getByTestId("preferences-message");
  // The quiet message area is there before it says anything, so that what arrives is read out.
  await expect(said).toHaveRole("status");
  await expect(said).toHaveText("");
  await form.getByRole("radio", { name: "Dark" }).check();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(said).toHaveText("Saved.");
  await expect(said).toHaveRole("status");
  await page.reload();
  await expect(form.getByRole("radio", { name: "Dark" })).toBeChecked();

  // In the other language the page is a new one: its notice has the focus.
  await form.getByRole("radio", { name: "नेपाली" }).check();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/ne\/account\/preferences\?saved=1$/);
  const notice = page.getByTestId("account-notice").filter({ visible: true });
  await expect(notice).toHaveText("सुरक्षित भयो।");
  await expect(notice).toBeFocused();
  await expect(form.getByRole("group", { name: "भाषा", exact: true })).toBeVisible();
  await expect(form.getByRole("radio", { name: "सिस्टमको डिफल्ट" })).toBeVisible();
  await expect(form.getByRole("button", { name: "परिवर्तन सुरक्षित गर्नुहोस्" })).toBeVisible();
  await close();
});

test("security: the password form waits to be asked for, and stays open to say what is wrong", async ({
  browser,
}) => {
  const { page, email, close } = await reader(browser);
  await page.goto("/en/account/security");
  await expect(page.getByText(email)).toBeVisible();
  const password = page.locator('input[name="password"]');
  await expect(password).toBeHidden();
  await page.getByTestId("password-open").click();
  await expect(page.locator("form.account-form[data-ready]")).toBeVisible();
  await password.fill("Changedplace12");
  await page.locator('input[name="confirm"]').fill("Changedplace13");
  await page.getByRole("button", { name: "Show the password" }).first().click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByTestId("account-message")).toHaveText(/different/);
  await expect(password).toBeVisible();
  await expect(password).toHaveAttribute("type", "password");
  await password.fill("Changedplace12");
  await page.locator('input[name="confirm"]').fill("Changedplace12");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/en\/account\?password=changed$/);
  await expect(page.getByTestId("account-notice")).toBeVisible();
  await expect(hubName(page)).toBeVisible();
  await close();
});

test("protected works: what can be opened now, with the way to go on; ended access shows nothing", async ({
  browser,
}) => {
  const { page, email, close } = await reader(browser);
  await page.goto("/en/account/protected-works");
  await expect(page.getByTestId("no-protected-works")).toBeVisible();
  expect(await page.content()).not.toContain(CHAPTER);
  sql(
    `insert into private.work_access_grants (work_id, user_id, key_version)
     select ${quote(guarded.id)}, u.id, k.key_version from auth.users u, private.work_access_keys k
     where u.email = ${quote(email)} and k.work_id = ${quote(guarded.id)}`,
  );
  await page.reload();
  const list = page.getByTestId("my-protected-works");
  await expect(list).toContainText(guarded.title);
  await expect(list).toContainText("Story · English · 2 chapters");
  await expect(list.getByTestId("resume")).toHaveCount(0);

  // Read a little of the second chapter: the list then offers to go on there.
  await page.goto(`/en/account/read/${guarded.slug}/c-2`);
  await expect(page.getByRole("heading", { name: `${CHAPTER} 2` })).toBeVisible();
  await page.evaluate(
    (id) => localStorage.setItem(`resume:${id}`, JSON.stringify({ chapter: "c-2", scroll: 0 })),
    guarded.id,
  );
  await page.goto("/en/account/protected-works");
  const go = list.getByRole("link", { name: /^Continue reading/ });
  await expect(go).toContainText(`${CHAPTER} 2`);
  expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  await go.click();
  await expect(page).toHaveURL(new RegExp(`/account/read/${guarded.slug}/c-2$`));
  await page.goto("/en/account/protected-works");
  // Anywhere else in the row opens the work.
  const row = (await list.locator("li").boundingBox())!;
  await page.mouse.click(row.x + row.width - 8, row.y + 10);
  await expect(page).toHaveURL(new RegExp(`/account/read/${guarded.slug}$`));

  newKey();
  await page.goto("/en/account/protected-works");
  await expect(page.getByTestId("no-protected-works")).toBeVisible();
  const html = await page.content();
  for (const gone of [guarded.title, CHAPTER]) expect(html).not.toContain(gone);
  await close();
});
