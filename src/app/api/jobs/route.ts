import { createHash, timingSafeEqual } from "node:crypto";
import { isRecoveryExpected, readJobsSecret } from "@/lib/env";
import { deliverMail } from "@/lib/mail/deliver";
import { sendListCopy } from "@/lib/recovery/copy";
import { sendNote } from "@/lib/recovery/notes";
import { clearFiles } from "@/features/support/files";
import { createSupabaseSiteClient } from "@/lib/supabase/site";

export const maxDuration = 60;

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * The regular jobs: emails that are due, notices about restrictions that have run out, technical
 * leftovers. A scheduler calls this every minute with `Authorization: Bearer <JOBS_SECRET>`. Two
 * calls at once do each thing once. The answer holds numbers only. What the retention periods
 * would delete is counted and nothing more until the owner switches it on in the database.
 *
 * 503 says that something is wrong and a scheduler should tell somebody: also when everything else was done but
 * a deletion or the list has not reached the place outside that is meant to have it.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = readJobsSecret();
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return new Response(null, { status: 404, headers });
  }
  const site = createSupabaseSiteClient();
  if (!site) return Response.json({ configured: false }, { status: 503, headers });
  const { data: jobs, error } = await site.rpc("run_jobs");
  if (error) return Response.json({ jobs: null }, { status: 503, headers });
  const files = await clearFiles(site);
  const mail = await deliverMail({ seconds: 25 });
  // First what is small, then the list with everything: each makes up for what failed before.
  const notes = await sendNote().catch(() => "late" as const);
  const copy = await sendListCopy().catch(() => "failed" as const);
  const recorded = notes === "recorded" && (copy === "sent" || copy === "unchanged");
  const status = isRecoveryExpected() && !recorded ? 503 : 200;
  return Response.json({ jobs, files, mail, notes, copy }, { status, headers });
}
