import type { LiteraryDoc } from "@/lib/content/doc/model";
import type { SaveResult } from "./autosave";

/**
 * Which text an editor opens with (found 2026-12-26; possibly the cause OI-43 looked for).
 *
 * The page that opened the editor carries the draft as it was then. Coming back to that page with
 * the browser's Back, the framework shows it again as it was, and the editor is made again from
 * it: the old text, without what was written and saved since. So only the first opening in a tab
 * uses the page's draft. After that the editor waits for a save still on its way and asks the
 * server; without an answer it takes the newest draft this tab knows.
 */
export type OpenedDraft = {
  title: string;
  doc: LiteraryDoc;
  version: number;
  savedAt: string | null;
};

const known = new Map<string, { newest: OpenedDraft | null; saving: Promise<unknown> }>();

/** Follows a save this tab has sent, so that a later opening knows its text and waits for it. */
export function followSave(
  docId: string,
  sent: { title: string; doc: unknown },
  save: Promise<SaveResult>,
): Promise<SaveResult> {
  const entry = known.get(docId) ?? { newest: null, saving: Promise.resolve() };
  known.set(docId, entry);
  const followed = save.then((result) => {
    if (result.kind === "saved" && result.version > (entry.newest?.version ?? 0)) {
      const { version, savedAt } = result;
      entry.newest = { title: sent.title, doc: sent.doc as LiteraryDoc, version, savedAt };
    }
    return result;
  });
  entry.saving = followed.catch(() => undefined);
  return followed;
}

/** The draft to open with: the page's own the first time, afterwards the newest there is. */
export async function draftToOpen(
  docId: string,
  page: OpenedDraft,
  load: () => Promise<OpenedDraft | { error: string }>,
  waitMs = 10_000,
): Promise<{ draft: OpenedDraft; returning: boolean }> {
  const entry = known.get(docId);
  if (!entry) {
    known.set(docId, { newest: null, saving: Promise.resolve() });
    return { draft: page, returning: false };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs);
  });
  const settled = async () => {
    let waited: Promise<unknown>;
    do {
      waited = entry.saving;
      await waited; // the last words may follow in one more save
    } while (entry.saving !== waited);
  };
  const ask = async () => {
    await settled();
    return load().catch(() => null);
  };
  const stored = await Promise.race([ask(), late]);
  clearTimeout(timer);
  if (stored && !("error" in stored)) return { draft: stored, returning: true };
  const newest = entry.newest;
  return { draft: newest && newest.version > page.version ? newest : page, returning: true };
}

/** For tests: a new tab. */
export function forgetOpenedDrafts() {
  known.clear();
}
