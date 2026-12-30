import { beforeEach, describe, expect, it, vi } from "vitest";

const secret = vi.fn<() => string | null>();
vi.mock("@/lib/env", () => ({ readJobsSecret: secret }));
const deliverMail = vi.fn(async () => ({ sent: 1, later: 0, failed: 0 }));
vi.mock("@/lib/mail/deliver", () => ({ deliverMail }));
const sendListCopy = vi.fn(async () => "off");
vi.mock("@/lib/recovery/copy", () => ({ sendListCopy }));
const sendNote = vi.fn(async () => "recorded");
vi.mock("@/lib/recovery/notes", () => ({ sendNote }));
const clearFiles = vi.fn(async () => 0);
vi.mock("@/features/support/files", () => ({ clearFiles }));
const rpc = vi.fn(async () => ({ data: { told: 0 }, error: null as object | null }));
vi.mock("@/lib/supabase/site", () => ({ createSupabaseSiteClient: () => ({ rpc }) }));
const { POST } = await import("./route");

const call = (authorization?: string) =>
  POST(
    new Request("https://site.example.org/api/jobs", {
      method: "POST",
      headers: authorization ? { authorization } : {},
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  secret.mockReturnValue("placeholder-secret-placeholder-secret");
});

describe("/api/jobs", () => {
  it("looks like no page to anybody without the secret", async () => {
    for (const given of [undefined, "Bearer wrong", "Bearer ", "placeholder-secret"]) {
      expect((await call(given)).status, given).toBe(404);
    }
    secret.mockReturnValue(null);
    expect((await call("Bearer null")).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("runs the jobs, the files, then the mail, and answers with numbers", async () => {
    const response = await call("Bearer placeholder-secret-placeholder-secret");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      jobs: { told: 0 },
      files: 0,
      mail: { sent: 1, later: 0, failed: 0 },
      notes: "recorded",
      copy: "off",
    });
    // A fault of the notes stops nothing else.
    sendNote.mockRejectedValueOnce(new Error("placeholder"));
    const again = await call("Bearer placeholder-secret-placeholder-secret");
    expect(await again.json()).toMatchObject({ notes: "late", copy: "off" });
  });

  it("sends nothing when the database cannot be reached", async () => {
    rpc.mockResolvedValueOnce({ data: null as never, error: { code: "x" } });
    expect((await call("Bearer placeholder-secret-placeholder-secret")).status).toBe(503);
    expect(deliverMail).not.toHaveBeenCalled();
  });
});
