import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The privacy policy and the terms (the owner's designs 03 and 04, 2026-12-28), and what
 * registration says about both and about age (design 06). The owner's words themselves are compared
 * with nothing here: they are drafts until they have been checked, and the pages say so.
 */
const LOCALES = ["en", "ne"] as const;
const NAMES = ["privacy", "terms"] as const;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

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
  await context.addCookies([{ name: "cookie-choice", value: "essential", url: baseURL! }]);
});

test("a draft for review: said on the page, and kept from search engines", async ({ page }) => {
  for (const locale of LOCALES) {
    for (const name of NAMES) {
      await page.goto(`/${locale}/${name}`);
      await expect(page.locator(".policy-head p")).toHaveText(
        locale === "en" ? /^Draft for review/ : /^समीक्षाका लागि मस्यौदा/,
      );
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.locator(".policy-section")).toHaveCount(8);
      // Nothing of the working notes, and no address.
      expect(await page.locator("main").innerText()).not.toMatch(/\*\*|\[|\]\(|@|TODO/);
    }
  }
});

test("On this page: every line leads to its section, and the current one is marked", async ({
  page,
}, info) => {
  const wide = info.project.name.startsWith("desktop");
  for (const locale of LOCALES) {
    for (const name of NAMES) {
      await page.goto(`/${locale}/${name}`);
      const fold = page.locator(".policy-fold");
      const list = wide ? page.locator(".policy-contents") : fold;
      await expect(fold).toBeVisible({ visible: !wide });
      // The script that folds the list again after a press.
      await expect(page.locator("[data-testid=theme-toggle][data-ready]")).toBeVisible();
      for (const n of [4, 8, 1]) {
        if (!wide) await fold.locator("summary").click();
        const link = list.locator("ol a").nth(n - 1);
        await link.click();
        await expect(page).toHaveURL(new RegExp(`#section-${n}$`));
        await expect(page.locator(`#section-${n}`)).toBeInViewport();
        if (wide) await expect(link).toHaveAttribute("aria-current", /.+/);
        else await expect(fold).not.toHaveAttribute("open");
      }
    }
  }
});

test("axe-clean in both themes, inside every width, also with larger text", async ({
  page,
}, info) => {
  test.slow();
  const widths = info.project.name === "desktop-chromium" ? [320, 390, 768, 1024, 1440] : [null];
  for (const locale of LOCALES) {
    for (const name of NAMES) {
      for (const width of widths) {
        if (width) await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/${name}`);
        await expect(page.locator("[data-testid=theme-toggle][data-ready]")).toBeVisible();
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme });
          await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
          const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
          expect(violations.map((v) => `${locale} ${name} ${width} ${v.id}`)).toEqual([]);
        }
        expect(await overflow(page), `${locale} ${name} ${width}`).toBeLessThanOrEqual(0);
        await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
        expect(await tooWide(page), `${locale} ${name} ${width} 200%`).toEqual([]);
      }
    }
  }
});

test.describe("registration", () => {
  const form = (page: Page) => page.locator("form[data-ready]").filter({ visible: true });
  const field = (page: Page, name: string) => form(page).locator(`input[name="${name}"]`);

  test("the age is asked, never decided: without it nothing is sent and nothing is lost", async ({
    page,
  }) => {
    for (const [locale, words] of [
      ["en", /^Please confirm your age to create an account\./],
      ["ne", /^खाता बनाउन आफ्नो उमेर पुष्टि गर्नुहोस्।/],
    ] as const) {
      const sent: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST") sent.push(request.url());
      });
      await page.goto(`/${locale}/account/sign-up`);
      const age = field(page, "age");
      await expect(age).not.toBeChecked();
      await expect(page.getByTestId("age-message")).toBeEmpty();
      await field(page, "displayName").fill("Placeholder reader");
      await field(page, "email").fill("reader@example.org");
      await field(page, "password").fill("Placeholder1234");
      await form(page).locator('button[type="submit"]').click();
      await expect(page.getByTestId("age-message")).toHaveText(words);
      await expect(age).toBeFocused();
      await expect(age).toHaveAttribute("aria-invalid", "true");
      await expect(age).toHaveAccessibleDescription(/\S/);
      await expect(field(page, "password")).toHaveValue("Placeholder1234");
      expect(sent).toEqual([]);
      // Confirmed: the reminder goes.
      await page.keyboard.press("Space");
      await expect(age).toBeChecked();
      await expect(page.getByTestId("age-message")).toBeEmpty();
      await expect(age).not.toHaveAttribute("aria-invalid");
    }
  });

  test("axe-clean with the reminder showing, inside every width", async ({ page }) => {
    for (const locale of LOCALES) {
      await page.goto(`/${locale}/account/sign-up`);
      await field(page, "displayName").fill("Placeholder reader");
      await field(page, "email").fill("reader@example.org");
      await field(page, "password").fill("Placeholder1234");
      await form(page).locator('button[type="submit"]').click();
      await expect(page.getByTestId("age-message")).not.toBeEmpty();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        expect(violations.map((v) => `${locale} ${colorScheme} ${v.id}`)).toEqual([]);
      }
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    }
  });

  test("both texts open beside the form, which keeps what was typed; guests can read on", async ({
    page,
    context,
  }) => {
    await page.goto("/en/account/sign-up");
    await field(page, "displayName").fill("Placeholder reader");
    for (const [name, path] of [
      ["Terms of use.", "terms"],
      ["Privacy policy.", "privacy"],
    ] as const) {
      const opened = context.waitForEvent("page");
      await form(page).getByRole("link", { name }).click();
      const tab = await opened;
      await expect(tab).toHaveURL(new RegExp(`/en/${path}$`));
      await tab.close();
    }
    await expect(field(page, "displayName")).toHaveValue("Placeholder reader");
    await page.getByTestId("continue-guest").click();
    await expect(page).toHaveURL(/\/en$/);
  });
});

test("browsers are never told to show an old copy while they fetch the new one", async ({
  request,
}) => {
  // Firefox keeps to "stale-while-revalidate": readers would see the old policy once more.
  for (const path of ["privacy", "terms", "terms/versions", "about"]) {
    const { status, cache } = await request
      .get(`/en/${path}`)
      .then((r) => ({ status: r.status(), cache: r.headers()["cache-control"] ?? "" }));
    expect(status, path).toBe(200);
    expect(cache, path).not.toMatch(/stale-while-revalidate|(?<!s-)max-?age=[1-9]/);
  }
});
