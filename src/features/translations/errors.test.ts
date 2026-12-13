import { describe, expect, it } from "vitest";
import { explainTranslationError } from "./errors";

describe("explainTranslationError", () => {
  it("passes the database's fixed explanations through", () => {
    expect(explainTranslationError("22023", "Restore the work from Trash before linking it.")).toBe(
      "Restore the work from Trash before linking it.",
    );
    expect(explainTranslationError("23505", "These works are already linked.")).toBe(
      "These works are already linked.",
    );
  });

  it("never shows any other database message", () => {
    const shown = explainTranslationError("23505", 'duplicate key value violates "works_pkey"');
    expect(shown).not.toContain("works_pkey");
    expect(explainTranslationError("42501", "permission denied for function")).toBe(
      "Your session has ended. Sign in again.",
    );
    expect(explainTranslationError("PT409", "x")).toMatch(/Reload the page/);
  });
});
