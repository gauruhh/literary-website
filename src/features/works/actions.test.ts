import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLACEHOLDER_DOC } from "@/lib/content/doc/fixtures";

/*
 * Unit tests for the draft actions (OI-43 content integrity): when the editor must retry a
 * save and when it must stop and keep the text in the window, that a stored draft that fails
 * validation is never handed to the editor, and that a chapter id from the browser must belong
 * to the work. The database rules are tested by pgTAP and the whole journey by e2e-auth.
 * Placeholder text only.
 */

class AuthorizationError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}
const requireAdmin = vi.fn(async () => ({}));
vi.mock("@/lib/auth/session", () => ({ AuthorizationError, requireAdmin: () => requireAdmin() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

type Result = { data: unknown; error: { code?: string; message?: string } | null };
let rpcResult: Result = { data: null, error: null };
let selectResult: Result = { data: null, error: null };
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => unknown>(() => ({
  single: async () => rpcResult,
  then: (resolve: (value: Result) => unknown) => resolve(rpcResult),
}));
const filters: [string, unknown][] = [];
function from(table: string) {
  filters.push(["table", table]);
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      filters.push([column, value]);
      return builder;
    },
    maybeSingle: async () => selectResult,
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const { keepUnsavedCopy, loadDraft, saveDraft } = await import("./actions");

const workId = "11111111-1111-4111-8111-111111111111";
const sectionId = "22222222-2222-4222-8222-222222222222";
const doc = JSON.stringify(PLACEHOLDER_DOC);
const draft = { workId, title: "Placeholder title", doc, expectedVersion: 3, mode: "autosave" };
const SESSION_EXPIRED = "Your session has ended. Sign in again; your text is still in this window.";

beforeEach(() => {
  vi.clearAllMocks();
  filters.length = 0;
  requireAdmin.mockImplementation(async () => ({}));
  rpcResult = { data: null, error: null };
  selectResult = { data: null, error: null };
});

describe("saveDraft", () => {
  it("without an administrator session: no write, no retry, the text stays in the window", async () => {
    requireAdmin.mockRejectedValueOnce(new AuthorizationError("mfa_required"));
    expect(await saveDraft(draft)).toEqual({
      kind: "error",
      message: SESSION_EXPIRED,
      retry: false,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a document the editor does not allow, without writing", async () => {
    const result = await saveDraft({ ...draft, doc: '{"type":"doc","content":[{"type":"x"}]}' });
    expect(result).toMatchObject({ kind: "error", retry: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves a work draft with the version the editor last saw", async () => {
    rpcResult = {
      data: { outcome: "saved", new_version: 4, saved_at: "2026-12-13T10:00:00Z" },
      error: null,
    };
    expect(await saveDraft(draft)).toEqual({
      kind: "saved",
      version: 4,
      savedAt: "2026-12-13T10:00:00Z",
    });
    expect(rpc).toHaveBeenCalledWith(
      "save_work_draft",
      expect.objectContaining({ p_work_id: workId, p_expected_version: 3, p_mode: "autosave" }),
    );
  });

  it("saves a chapter draft through the chapter function", async () => {
    rpcResult = {
      data: { outcome: "saved", new_version: 2, saved_at: "2026-12-13T10:00:00Z" },
      error: null,
    };
    await saveDraft({ ...draft, sectionId });
    expect(rpc).toHaveBeenCalledWith(
      "save_section_draft",
      expect.objectContaining({ p_section_id: sectionId }),
    );
  });

  it("reports a conflict with the stored version (never overwrites it)", async () => {
    rpcResult = {
      data: { outcome: "conflict", new_version: 7, saved_at: "2026-12-13T10:01:00Z" },
      error: null,
    };
    expect(await saveDraft(draft)).toEqual({
      kind: "conflict",
      version: 7,
      savedAt: "2026-12-13T10:01:00Z",
    });
  });

  it("retries a transient failure, but not a missing work or lost rights", async () => {
    rpcResult = { data: null, error: { code: "08006", message: "connection failure" } };
    expect(await saveDraft(draft)).toEqual({
      kind: "error",
      message: "The draft could not be saved.",
      retry: true,
    });
    rpcResult = { data: null, error: { code: "P0002", message: "Work not found." } };
    expect(await saveDraft(draft)).toMatchObject({ kind: "error", retry: false });
    rpcResult = { data: null, error: { code: "42501", message: "denied" } };
    expect(await saveDraft(draft)).toEqual({
      kind: "error",
      message: SESSION_EXPIRED,
      retry: false,
    });
  });

  it("treats an empty answer as a failure to retry, never as saved", async () => {
    rpcResult = { data: null, error: null };
    expect(await saveDraft(draft)).toMatchObject({ kind: "error", retry: true });
  });

  it("never passes database detail to the browser", async () => {
    rpcResult = { data: null, error: { code: "XX000", message: "secret internal detail" } };
    const result = await saveDraft(draft);
    expect(JSON.stringify(result)).not.toContain("secret internal detail");
  });
});

describe("loadDraft", () => {
  it("refuses malformed ids without reading", async () => {
    expect(await loadDraft("not-a-uuid")).toEqual({ error: "The draft could not be loaded." });
    expect(await loadDraft(workId, "not-a-uuid")).toEqual({
      error: "The draft could not be loaded.",
    });
    expect(filters).toEqual([]);
  });

  it("returns a valid stored draft", async () => {
    selectResult = {
      data: { title: "Placeholder", doc: PLACEHOLDER_DOC, version: 5, updated_at: "t" },
      error: null,
    };
    expect(await loadDraft(workId)).toMatchObject({
      title: "Placeholder",
      version: 5,
      savedAt: "t",
    });
    expect(filters).toContainEqual(["table", "work_drafts"]);
  });

  it("reads a chapter draft only under its own work", async () => {
    selectResult = {
      data: { title: "Placeholder", doc: PLACEHOLDER_DOC, version: 1, updated_at: "t" },
      error: null,
    };
    await loadDraft(workId, sectionId);
    expect(filters).toContainEqual(["section_id", sectionId]);
    expect(filters).toContainEqual(["work_sections.work_id", workId]);
  });

  it("never hands the editor a stored draft that fails validation", async () => {
    selectResult = {
      data: {
        title: "x",
        doc: { type: "doc", content: [{ type: "script" }] },
        version: 1,
        updated_at: "t",
      },
      error: null,
    };
    expect(await loadDraft(workId)).toEqual({ error: "The stored draft did not pass validation." });
  });
});

describe("keepUnsavedCopy", () => {
  const copy = { workId, title: "Placeholder", doc };

  it("keeps the text as a revision", async () => {
    expect(await keepUnsavedCopy(copy)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith(
      "keep_unsaved_copy",
      expect.objectContaining({ p_work_id: workId, p_section_id: null }),
    );
  });

  it("refuses a chapter of another work, changing nothing", async () => {
    selectResult = { data: null, error: null };
    expect(await keepUnsavedCopy({ ...copy, sectionId })).toEqual({
      error: "Your text could not be kept, so nothing was changed.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says so when the database refuses", async () => {
    rpcResult = { data: null, error: { code: "42501", message: "denied" } };
    expect(await keepUnsavedCopy(copy)).toEqual({
      error: "Your text could not be kept, so nothing was changed.",
    });
  });
});
