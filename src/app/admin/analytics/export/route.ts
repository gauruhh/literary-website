import { loadOverview } from "@/features/analytics/dashboard";
import { parsePeriod, toCsv } from "@/features/analytics/report";
import { checkAdminSession } from "@/lib/auth/session";

/*
 * Phase 6 CSV export of the aggregates shown on the dashboard (plan section 1): per day, per
 * work and per referring host. Never anything per visitor (nothing per visitor is kept beyond
 * two days, and none of it is readable here). Administrator with MFA only; the proxy also gates
 * /admin and marks the response no-store.
 */
export async function GET(request: Request): Promise<Response> {
  const session = await checkAdminSession();
  if (!session.ok) return new Response("Forbidden", { status: 403 });
  const period = parsePeriod(new URL(request.url).searchParams.get("days"));
  const report = await loadOverview(period);
  if (report.state !== "ready") return new Response("Analytics is not available", { status: 503 });

  const rows: (string | number | null)[][] = [
    ["section", "key", "title", "views", "visitor_days", "estimated_reads"],
    ...report.days.map((d) => ["day", d.day, null, d.views, d.visitorDays, d.reads]),
    ...report.works.map((w) => ["work", w.slug, w.title, w.views, w.visitorDays, w.reads]),
    ...report.referrers.map((r) => ["referrer", r.host, null, r.views, null, null]),
    ...(["country", "device"] as const).flatMap((part) =>
      (report.audience?.[part] ?? []).map((row) => [
        part,
        row.name,
        null,
        row.views,
        row.visitorDays,
        null,
      ]),
    ),
  ];
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="analytics-${report.current.from}-${report.current.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
