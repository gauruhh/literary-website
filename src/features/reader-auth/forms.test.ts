import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const none = async () => ({});
vi.mock("./actions", () => ({
  requestPasswordReset: none,
  resendConfirmation: none,
  signIn: none,
  signUp: none,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/" }));
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
const { SignUpForm } = await import("./forms");

describe("the registration form", () => {
  const html = (terms?: string) =>
    renderToStaticMarkup(
      createElement(SignUpForm, {
        locale: "en",
        labels: { messages: {}, passwordRules: [] } as unknown as ComponentProps<
          typeof SignUpForm
        >["labels"],
        age: { label: "Placeholder age", hint: "Placeholder hint" },
        agreement: "Placeholder agreement",
        terms,
      }),
    );
  it("carries the version of the Terms it names, and none before the first", () => {
    expect(html("1.0")).toContain('<input type="hidden" name="terms" value="1.0"/>');
    expect(html()).not.toContain('name="terms"');
  });
});
