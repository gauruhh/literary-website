import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * What needs an account since 2026-12-28 (owner), as a guest finds it: the four icons and the
 * Contact link are there for everyone, lead to the site's own sign-in prompt, and nothing a guest
 * can get from the site says where the author's pages elsewhere are. Signed-in readers:
 * e2e-auth/members.spec.ts. The site under test has made-up addresses (playwright.config.ts).
 */
const LOCALES = ["en", "ne"] as const;
const NETWORKS = ["facebook", "x", "whatsapp", "instagram"] as const;
/** Every way one of the four addresses could be written down. */
const ADDRESS =
  /(?:facebook|instagram|whatsapp)\.com|\/\/x\.com|twitter\.com|wa\.me|1PlaceHolder|placeholder_x|0000Placeholder|placeholder\.ig|SOCIAL_[A-Z]+_URL/;
const WORDS = {
  en: {
    open: (name: string) => `Sign in to open ${name}`,
    write: "Sign in to write to the author",
    signIn: "Sign in",
    create: "Create an account",
  },
  ne: {
    open: (name: string) => `${name} खोल्न साइन इन गर्नुहोस्`,
    write: "लेखकलाई लेख्न साइन इन गर्नुहोस्",
    signIn: "साइन इन गर्नुहोस्",
    create: "खाता बनाउनुहोस्",
  },
};
/** The account pages' own policy, new for every answer; not the public pages' (ADR-013). */
const strict = (policy: string | undefined) => {
  const scripts = /script-src [^;]*/.exec(policy ?? "")?.[0];
  expect(scripts).toMatch(/'nonce-/);
  expect(scripts).not.toContain("unsafe-inline");
};
const panel = (page: Page) => page.getByTestId("guest-panel");

async function prompt(page: Page, locale: "en" | "ne", title: string, back: string) {
  await expect(panel(page).getByRole("heading")).toHaveText(title);
  const next = `?next=${encodeURIComponent(back)}`;
  for (const [name, form] of [
    [WORDS[locale].create, "sign-up"],
    [WORDS[locale].signIn, "sign-in"],
  ] as const) {
    await expect(panel(page).getByRole("link", { name, exact: true })).toHaveAttribute(
      "href",
      `/${locale}/account/${form}${next}`,
    );
  }
}

test("each icon opens the sign-in prompt in a new tab, in the page's language", async ({
  page,
  context,
}) => {
  test.slow();
  const asked: string[] = [];
  context.on("request", (request) => asked.push(request.url()));
  for (const locale of LOCALES) {
    await page.goto(`/${locale}/privacy`);
    const links = page.locator(".site-footer .social-link");
    for (const [index, network] of NETWORKS.entries()) {
      const opened = context.waitForEvent("page");
      await links.nth(index).click();
      const tab = await opened;
      await expect(tab).toHaveURL(new RegExp(`/${locale}/go/${network}$`));
      const name = (await links.nth(index).innerText()).replace(/\s*\(.*/, "");
      await prompt(tab, locale, WORDS[locale].open(name), `/${locale}/go/${network}`);
      await tab.close();
    }
    await expect(page).toHaveURL(new RegExp(`/${locale}/privacy$`));
  }
  // Not one request left the site.
  const host = new URL(page.url()).host;
  expect(asked.filter((url) => new URL(url).host !== host)).toEqual([]);
});

test("Contact: the link is there, the prompt stands in the form's place", async ({ page }) => {
  for (const locale of LOCALES) {
    await page.goto(`/${locale}/privacy`);
    await page.locator(`.site-footer a[href="/${locale}/contact"]`).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/contact$`));
    await prompt(page, locale, WORDS[locale].write, `/${locale}/contact`);
    await expect(page.getByTestId("contact-form")).toHaveCount(0);
    await expect(page.locator("textarea")).toHaveCount(0);
  }
});

test("asked directly, or with a made-up session: never an address, never kept", async ({
  request,
  baseURL,
}) => {
  const session = `base64-${Buffer.from(
    JSON.stringify({
      access_token: `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(
        JSON.stringify({
          sub: "55555555-5555-4555-8555-555555555555",
          role: "authenticated",
          email: "forged@example.org",
          exp: 4_102_444_800,
        }),
      ).toString("base64url")}.`,
      refresh_token: "forged",
      token_type: "bearer",
      expires_at: 4_102_444_800,
      user: { id: "55555555-5555-4555-8555-555555555555", email: "forged@example.org" },
    }),
  ).toString("base64url")}`;
  for (const cookie of ["", `sb-127-auth-token=${session}`]) {
    for (const network of NETWORKS) {
      for (const query of ["", "?lang=en", "?next=https://example.org", "?to=//example.org"]) {
        const answer = await request.get(`/go/${network}${query}`, {
          maxRedirects: 0,
          headers: cookie ? { cookie } : {},
        });
        const locale = query === "?lang=en" ? "en" : "ne";
        expect(answer.status()).toBe(303);
        expect(new URL(answer.headers()["location"]!, baseURL).href).toBe(
          `${baseURL}/${locale}/go/${network}`,
        );
        expect(answer.headers()["cache-control"]).toMatch(/private.*no-store/);
        expect(answer.headers()["referrer-policy"]).toBe("no-referrer");
        expect(JSON.stringify(answer.headers()) + (await answer.text())).not.toMatch(ADDRESS);
      }
      const page = await request.get(`/en/go/${network}`, { headers: cookie ? { cookie } : {} });
      expect(page.headers()["cache-control"]).toMatch(/private.*no-store/);
      strict(page.headers()["content-security-policy"]);
      const html = await page.text();
      expect(html).toContain("guest-panel");
      expect(html).not.toMatch(ADDRESS);
    }
    const answer = await request.get("/en/contact", { headers: cookie ? { cookie } : {} });
    strict(answer.headers()["content-security-policy"]);
    const contact = await answer.text();
    expect(contact).toContain("guest-panel");
    expect(contact).not.toMatch(/contact-form|forged@/);
  }
  // Four names, and nothing else; no other site to be led to.
  for (const path of ["/en/go", "/en/go/linkedin"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  // A name with a dot passes the proxy by, like a file: the page itself then knows nothing of it.
  for (const path of ["/ne/go/https:%2F%2Fexample.org", "/go/https:%2F%2Fexample.org"]) {
    const answer = await request.get(path, { maxRedirects: 0 });
    expect(answer.headers()["location"], path).toBeUndefined();
    expect(await answer.text(), path).not.toMatch(/http-equiv="refresh"|guest-panel/);
  }
});

test("no page, script, style, source map or list of the site says an address", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "the same files for every browser");
  test.slow();
  const files = new Set<string>(["/sitemap.xml", "/robots.txt"]);
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (/\.(?:js|css)$/.test(url.pathname)) files.add(url.pathname);
  });
  for (const locale of LOCALES) {
    for (const path of [
      "",
      "/about",
      "/contact",
      "/go/x",
      "/privacy",
      "/search",
      "/account/sign-in",
    ]) {
      await page.goto(`/${locale}${path}`);
      await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
      expect(await page.content(), path).not.toMatch(ADDRESS);
      // What the router asks for in the background.
      const flight = await request.get(`/${locale}${path}`, { headers: { RSC: "1" } });
      expect(await flight.text(), path).not.toMatch(ADDRESS);
    }
  }
  expect(files.size).toBeGreaterThan(10);
  for (const file of files) {
    expect(await (await request.get(file)).text(), file).not.toMatch(ADDRESS);
    if (/\.(?:js|css)$/.test(file)) {
      expect((await request.get(`${file}.map`)).status(), `${file}.map`).toBe(404);
    }
  }
});

test("the prompts: axe-clean in both themes, inside every width", async ({ page }) => {
  test.slow();
  for (const path of ["/en/go/whatsapp", "/ne/contact"]) {
    await page.goto(path);
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations.map((v) => `${path} ${colorScheme} ${v.id}`)).toEqual([]);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});
