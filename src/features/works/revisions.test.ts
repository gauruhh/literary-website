import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLACEHOLDER_DOC } from "@/lib/content/doc/fixtures";

/*
 * Unit tests for creating a work and for the revision history (OI-43 content integrity):
 * history and previews are read only for the work (and chapter) in the request, a stored
 * version that fails validation is never shown or restored as text, a restore that meets a
 * newer draft reports a conflict instead of overwriting it, and a chapter of another work is
 * refused before anything is written. pgTAP covers the database functions; e2e-auth the
 * History panel. Placeholder text only.
 */

class AuthorizationError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}
const requireAdmin = vi.fn(async () => ({}));
vi.mock("@/lib/auth/session", () => ({ AuthorizationError, requireAdmin: () => requireAdmin() }));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));

type Result = { data: unknown; error: { code?: string } | null };
let rpcResult: Result = { data: null, error: null };
let tables: Record<string, Result> = {};
const calls: unknown[][] = [];
const rpc = vi.fn((name: string, args: Record<string, unknown>) => {
  calls.push(["rpc", name, args]);
  return { single: async () => rpcResult, then: (r: (v: Result) => unknown) => r(rpcResult) };
});
function from(table: string) {
  const answer = () => tables[table] ?? { data: null, error: null };
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "is", "order", "limit"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([table, method, ...args]);
      return builder;
    };
  }
  builder.maybeSingle = async () => answer();
  builder.then = (resolve: (value: Result) => unknown) => resolve(answer());
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const { createWork, listRevisions, previewRevision, restoreRevision } = await import("./actions");

const workId = "11111111-1111-4111-8111-111111111111";
const sectionId = "22222222-2222-4222-8222-222222222222";
const revisionId = "33333333-3333-4333-8333-333333333333";
const INVALID_DOC = { type: "doc", content: [{ type: "script" }] };

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  requireAdmin.mockImplementation(async () => ({}));
  rpcResult = { data: null, error: null };
  tables = {};
});

describe("createWork", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };
  const values = { kind: "poem", lang: "ne", title: "Placeholder poem", slug: "placeholder-poem" };

  it("reports each invalid field, without writing", async () => {
    const state = await createWork(
      {},
      form({ kind: "pdf", lang: "fr", title: "", slug: "Bad Slug" }),
    );
    expect(Object.keys(state.fieldErrors ?? {}).sort()).toEqual(["kind", "lang", "slug", "title"]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a used address is reported on the address field", async () => {
    rpcResult = { data: null, error: { code: "23505" } };
    expect(await createWork({}, form(values))).toEqual({
      fieldErrors: { slug: "Another work already uses this web address." },
    });
  });

  it("creates the work and its draft together, then opens it", async () => {
    rpcResult = { data: workId, error: null };
    await expect(createWork({}, form(values))).rejects.toThrow(`/admin/works/${workId}`);
    expect(calls).toContainEqual([
      "rpc",
      "create_work",
      { p_kind: "poem", p_lang: "ne", p_slug: "placeholder-poem", p_title: "Placeholder poem" },
    ]);
  });
});

describe("listRevisions", () => {
  it("reads only this work's own history (no chapter) and counts words per version", async () => {
    tables.works = { data: { lang: "en" }, error: null };
    tables.work_revisions = {
      data: [
        {
          id: revisionId,
          reason: "autosave",
          created_at: "t2",
          title: "Placeholder",
          doc: PLACEHOLDER_DOC,
        },
        { id: "r-bad", reason: "manual", created_at: "t1", title: null, doc: INVALID_DOC },
      ],
      error: null,
    };
    const list = await listRevisions(workId);
    if ("error" in list) throw new Error(list.error);
    expect(list.map((r) => r.id)).toEqual([revisionId, "r-bad"]);
    expect(list[0]!.words).toBeGreaterThan(0);
    expect(list[1]!.words).toBe(0);
    expect(calls).toContainEqual(["work_revisions", "eq", "work_id", workId]);
    expect(calls).toContainEqual(["work_revisions", "is", "section_id", null]);
    expect(calls).toContainEqual(["work_revisions", "limit", 100]);
  });

  it("a chapter's history is filtered by the chapter", async () => {
    tables.work_revisions = { data: [], error: null };
    await listRevisions(workId, sectionId);
    expect(calls).toContainEqual(["work_revisions", "eq", "section_id", sectionId]);
  });

  it("malformed ids or a failed read give an error, never an empty history", async () => {
    expect(await listRevisions("x")).toEqual({ error: "The history could not be loaded." });
    tables.work_revisions = { data: null, error: { code: "XX000" } };
    expect(await listRevisions(workId)).toEqual({ error: "The history could not be loaded." });
  });
});

describe("previewRevision", () => {
  it("shows a version of this work as plain text", async () => {
    tables.work_revisions = {
      data: { title: "Placeholder", doc: PLACEHOLDER_DOC, created_at: "t" },
      error: null,
    };
    const preview = await previewRevision({ workId, revisionId });
    expect(preview).toMatchObject({ title: "Placeholder", createdAt: "t" });
    expect(calls).toContainEqual(["work_revisions", "eq", "work_id", workId]);
    expect(calls).toContainEqual(["work_revisions", "is", "section_id", null]);
  });

  it("never shows a version that fails validation", async () => {
    tables.work_revisions = {
      data: { title: "x", doc: INVALID_DOC, created_at: "t" },
      error: null,
    };
    expect(await previewRevision({ workId, revisionId })).toEqual({
      error: "This version did not pass validation.",
    });
  });
});

describe("restoreRevision", () => {
  const request = { workId, revisionId, expectedVersion: 4 };

  it("a chapter of another work is refused before anything is written", async () => {
    tables.work_sections = { data: null, error: null };
    expect(await restoreRevision({ ...request, sectionId })).toEqual({
      kind: "error",
      message: "The version could not be restored.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a newer draft is reported as a conflict, never overwritten", async () => {
    rpcResult = { data: { outcome: "conflict" }, error: null };
    expect(await restoreRevision(request)).toEqual({ kind: "conflict" });
    expect(calls).toContainEqual([
      "rpc",
      "restore_work_revision",
      { p_work_id: workId, p_revision_id: revisionId, p_expected_version: 4 },
    ]);
  });

  it("after a restore the editor receives the stored draft, validated", async () => {
    rpcResult = { data: { outcome: "restored" }, error: null };
    tables.work_drafts = {
      data: { title: "Placeholder", doc: PLACEHOLDER_DOC, version: 5, updated_at: "t" },
      error: null,
    };
    expect(await restoreRevision(request)).toMatchObject({
      kind: "restored",
      title: "Placeholder",
      version: 5,
    });
  });

  it("a failed restore says so, without database detail", async () => {
    rpcResult = { data: null, error: { code: "XX000" } };
    expect(await restoreRevision(request)).toEqual({
      kind: "error",
      message: "The version could not be restored.",
    });
  });

  it("a chapter of this work is restored through the chapter function", async () => {
    tables.work_sections = { data: { id: sectionId }, error: null };
    rpcResult = { data: { outcome: "conflict" }, error: null };
    await restoreRevision({ ...request, sectionId });
    expect(calls).toContainEqual([
      "rpc",
      "restore_section_revision",
      { p_section_id: sectionId, p_revision_id: revisionId, p_expected_version: 4 },
    ]);
  });
});
