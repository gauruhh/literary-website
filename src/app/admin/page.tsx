import { auditLabel } from "@/features/publishing/audit-labels";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { FavouritesPanel } from "@/features/publishing/FavouritesPanel";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function authMethods(claims: Record<string, unknown> | undefined): string {
  const amr = Array.isArray(claims?.amr) ? claims.amr : [];
  const methods = amr
    .map((entry: unknown) =>
      typeof entry === "string"
        ? entry
        : typeof entry === "object" && entry !== null && "method" in entry
          ? String(entry.method)
          : null,
    )
    .filter((method): method is string => Boolean(method));
  return methods.length ? [...new Set(methods)].join(", ") : "unknown";
}

/**
 * Admin home. Milestone 1 shows the verified session and recent audit entries; works,
 * collections and media management arrive in later milestones.
 */
export default async function AdminDashboardPage() {
  const viewer = await requireAdminPage();
  const supabase = await createSupabaseServerClient();
  const [{ data: claimsData }, { data: audit, error: auditError }] = await Promise.all([
    supabase.auth.getClaims(),
    // RLS: only an administrator with an aal2 session can read the audit log.
    supabase
      .from("audit_log")
      .select("id, action, entity, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const claims = claimsData?.claims as Record<string, unknown> | undefined;

  return (
    <>
      <AdminNav current="/admin" userId={viewer.userId} />
      <div className="space-y-10">
        <h1 className="font-display text-3xl">Dashboard</h1>

        <section aria-labelledby="session-heading" className="space-y-3">
          <h2 id="session-heading" className="font-display text-xl">
            Session
          </h2>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2" data-testid="session">
            <dt className="text-ink-muted">Administrator role (database)</dt>
            <dd>confirmed</dd>
            <dt className="text-ink-muted">Assurance level</dt>
            <dd data-testid="session-aal">
              {viewer.aal === "aal2" ? "aal2 (two-factor verified)" : viewer.aal}
            </dd>
            <dt className="text-ink-muted">Role claim in access token</dt>
            <dd data-testid="session-role-claim">
              {typeof claims?.user_role === "string" ? claims.user_role : "none"}
            </dd>
            <dt className="text-ink-muted">Sign-in methods</dt>
            <dd data-testid="session-amr">{authMethods(claims)}</dd>
          </dl>
        </section>

        <section aria-labelledby="favourites-heading" className="space-y-3">
          <h2 id="favourites-heading" className="font-display text-xl">
            Home favourites
          </h2>
          <FavouritesPanel />
        </section>

        <section aria-labelledby="audit-heading" className="space-y-3">
          <h2 id="audit-heading" className="font-display text-xl">
            Recent activity
          </h2>
          {auditError ? (
            <p role="alert" className="text-danger">
              The audit log could not be loaded.
            </p>
          ) : audit && audit.length > 0 ? (
            <table className="w-full text-left text-sm" data-testid="audit-log">
              <thead className="text-ink-muted">
                <tr>
                  <th scope="col" className="py-1 pr-4 font-medium">
                    When (UTC)
                  </th>
                  <th scope="col" className="py-1 pr-4 font-medium">
                    Action
                  </th>
                  <th scope="col" className="py-1 font-medium">
                    Record
                  </th>
                </tr>
              </thead>
              <tbody>
                {audit.map((entry) => (
                  <tr key={entry.id} className="border-t border-parchment">
                    <td className="py-1 pr-4">{dateTime.format(new Date(entry.created_at))}</td>
                    <td className="py-1 pr-4">
                      {auditLabel(entry.action)}{" "}
                      <span className="font-mono text-xs text-ink-muted">{entry.action}</span>
                    </td>
                    <td className="py-1 font-mono">{entry.entity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-ink-muted">No activity recorded yet.</p>
          )}
        </section>

        <p>
          <Link href="/admin/works" className="underline underline-offset-4">
            Go to your works
          </Link>
          <span className="text-ink-muted">
            {" "}
            · Collections and media arrive in later milestones.
          </span>
        </p>
      </div>
    </>
  );
}
