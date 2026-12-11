"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/features/publishing/actions";
import { slugSchema } from "@/features/works/schema";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { KEY_PROBLEM_MESSAGES } from "./key-rules";

/*
 * The administrator's access controls for a work (Phase 5 C7, D9 and D10). Every action
 * re-checks the aal2 administrator and validates its input; the database checks again (aal2,
 * key rules, the D10 acknowledgement) and audits every change. A key is passed to the database
 * once, as a bound parameter: it is never logged, returned, stored in state or put in a URL.
 *
 * After a change, the work's cached public entries expire at once (work, address, catalogue,
 * engagement), so a work made protected loses its cached text in the same action.
 */

const SESSION_EXPIRED = "Your session has ended. Sign in again.";
const FAILED = "The change could not be made. Nothing was changed; try again.";

/** Database messages shown as written: our own rule messages, which never contain a key. */
const KNOWN_MESSAGES = new Set<string>([
  ...Object.values(KEY_PROBLEM_MESSAGES),
  "Confirm that copies made while the work was public cannot be recalled.",
  "Only a protected work has a key.",
  "This work has no key.",
]);

async function admin() {
  try {
    return await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

const id = z.uuid();
// Bounded only to cap the request; the key rules are the database's (and the form's).
const keyText = z.string().max(300);
const target = z.object({ workId: id, slug: slugSchema });

function explain(error: { code?: string; message?: string } | null): string {
  if (error?.code === "42501") return SESSION_EXPIRED;
  if (error?.code === "P0002") return "This work or grant no longer exists.";
  if (error?.code === "22023" && error.message && KNOWN_MESSAGES.has(error.message)) {
    return error.message;
  }
  return FAILED;
}

function expire(workId: string, slug: string) {
  updateTag(cacheTags.work(workId));
  updateTag(cacheTags.workSlug(slug));
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.engagement(workId));
  refresh();
}

function readTarget(formData: FormData) {
  return target.safeParse({ workId: text(formData, "workId"), slug: text(formData, "slug") });
}

function readNewKey(formData: FormData): { key: string } | { error: string } {
  const key = keyText.safeParse(text(formData, "key") ?? "");
  const again = keyText.safeParse(text(formData, "keyAgain") ?? "");
  if (!key.success || !again.success) return { error: FAILED };
  if (key.data.normalize("NFC") !== again.data.normalize("NFC")) {
    return { error: "The two keys are not the same. Enter the key twice." };
  }
  return { key: key.data };
}

/** Public ↔ protected. Protecting needs a key and, for a work that has been public, D10's acknowledgement. */
export async function setAccessLevel(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const work = readTarget(formData);
  const level = z.enum(["public", "protected"]).safeParse(text(formData, "level"));
  if (!work.success || !level.success) return { error: FAILED };
  let key: string | null = null;
  if (level.data === "protected") {
    const read = readNewKey(formData);
    if ("error" in read) return { error: read.error };
    key = read.key;
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_work_access_level", {
    p_work_id: work.data.workId,
    p_level: level.data,
    ...(key === null ? {} : { p_key: key }),
    p_acknowledge_copies: text(formData, "acknowledge") === "on",
  });
  if (error) return { error: explain(error) };
  expire(work.data.workId, work.data.slug);
  return {
    done:
      level.data === "protected"
        ? "The work is protected. Readers need its key; give it to them outside the site."
        : "The work is public. Everyone can read it; earlier grants have ended.",
  };
}

/** A new key: every earlier grant ends at the reader's next request. */
export async function changeAccessKey(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const work = readTarget(formData);
  if (!work.success) return { error: FAILED };
  const read = readNewKey(formData);
  if ("error" in read) return { error: read.error };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_work_access_key", {
    p_work_id: work.data.workId,
    p_key: read.key,
  });
  if (error) return { error: explain(error) };
  expire(work.data.workId, work.data.slug);
  return { done: "The key was changed. Everyone who had access needs the new key." };
}

/** Revokes the key: the work stays protected and listed; nobody can unlock it until a new key is set. */
export async function revokeAccessKey(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const work = readTarget(formData);
  if (!work.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("revoke_work_access_key", { p_work_id: work.data.workId });
  if (error) return { error: explain(error) };
  expire(work.data.workId, work.data.slug);
  return { done: "The key was revoked. All access has ended; set a new key to let readers in." };
}

/** Pauses or resumes new unlocks (D7); readers who already have access keep it. */
export async function setUnlockPaused(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const work = readTarget(formData);
  const paused = z.enum(["true", "false"]).safeParse(text(formData, "paused"));
  if (!work.success || !paused.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_work_unlock_paused", {
    p_work_id: work.data.workId,
    p_paused: paused.data === "true",
  });
  if (error) return { error: explain(error) };
  refresh();
  return {
    done:
      paused.data === "true"
        ? "New unlocks are paused. Readers who already have access keep it."
        : "New unlocks are allowed again.",
  };
}

/** Ends one reader's access. They can unlock again while they know the current key. */
export async function revokeAccessGrant(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const work = readTarget(formData);
  const user = id.safeParse(text(formData, "userId"));
  if (!work.success || !user.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("revoke_work_access_grant", {
    p_work_id: work.data.workId,
    p_user_id: user.data,
  });
  if (error) return { error: explain(error) };
  refresh();
  return {
    done: "That reader's access has ended. To keep them out for good, change the key as well.",
  };
}
