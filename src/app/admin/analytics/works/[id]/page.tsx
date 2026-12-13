import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { DayChart } from "@/features/analytics/DayChart";
import { EstimatesNote, Tile } from "@/features/analytics/DashboardParts";
import { loadWorkReport } from "@/features/analytics/dashboard";
import {
  change,
  formatChange,
  formatCount,
  formatRate,
  MIN_RATE_VIEWS,
  parsePeriod,
  PERIODS,
  readThrough,
} from "@/features/analytics/report";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Work analytics" };

const REACTIONS: [string, string][] = [
  ["loved", "Loved it"],
  ["heartbreaking", "Heartbreaking"],
  ["thought_provoking", "Thought-provoking"],
  ["beautiful", "Beautiful"],
  ["emotional", "Emotional"],
];

/* Phase 6: one work's daily views, visitor-days, estimated reads and engagement (aggregates). */
export default async function WorkAnalyticsPage({
  params,
  searchParams,
}: PageProps<"/admin/analytics/works/[id]">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const period = parsePeriod((await searchParams).days);
  const report = await loadWorkReport(id, period);
  if (report.state === "missing") notFound();

  return (
    <>
      <AdminNav current="/admin/analytics" userId={viewer.userId} />
      <div className="space-y-10" data-testid="work-analytics">
        <header className="space-y-3">
          <p>
            <Link
              href={`/admin/analytics?days=${period}`}
              className="inline-flex min-h-6 items-center underline"
            >
              All analytics
            </Link>
          </p>
          <h1 className="font-display text-3xl">
            {report.state === "ready" ? (
              <span lang={report.work.lang}>{report.work.title}</span>
            ) : (
              "Work analytics"
            )}
          </h1>
          <EstimatesNote />
        </header>
        {report.state === "unavailable" ? (
          <p role="status">
            Analytics is not available yet: the analytics migration (15) has not been applied to
            this database, or it could not be read.
          </p>
        ) : (
          <>
            <p>
              {report.work.kind} · {report.work.lang} · {report.work.accessLevel} ·{" "}
              <Link
                href={`/admin/works/${report.work.id}`}
                className="inline-flex min-h-6 items-center underline"
              >
                Edit the work
              </Link>
            </p>
            <nav aria-label="Period" className="flex flex-wrap gap-x-4 gap-y-2">
              <span className="text-ink-muted">Period:</span>
              {PERIODS.map((option) => (
                <Link
                  key={option.days}
                  href={`/admin/analytics/works/${report.work.id}?days=${option.days}`}
                  aria-current={option.days === period ? "page" : undefined}
                  className="inline-flex min-h-6 items-center underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline"
                >
                  {option.label}
                </Link>
              ))}
            </nav>
            <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4" data-testid="work-tiles">
              <Tile
                label="Views"
                value={formatCount(report.now.views)}
                delta={formatChange(change(report.now.views, report.before.views))}
              />
              <Tile
                label="Visitor-days"
                value={formatCount(report.now.visitorDays)}
                delta={formatChange(change(report.now.visitorDays, report.before.visitorDays))}
                note="One visitor counted once per day."
              />
              <Tile
                label="Estimated reads"
                value={formatCount(report.now.reads)}
                delta={formatChange(change(report.now.reads, report.before.reads))}
                note="The end of the text came into view; counted once per visitor and day."
              />
              <Tile
                label="Estimated read-through"
                value={formatRate(readThrough(report.now.reads, report.now.views, MIN_RATE_VIEWS))}
                delta={`shown from ${MIN_RATE_VIEWS} views`}
              />
            </dl>
            <div className="grid gap-8 xl:grid-cols-3">
              <DayChart
                id="work-views"
                title="Views"
                data={report.days.map((d) => ({ day: d.day, value: d.views }))}
              />
              <DayChart
                id="work-visitor-days"
                title="Visitor-days"
                data={report.days.map((d) => ({ day: d.day, value: d.visitorDays }))}
              />
              <DayChart
                id="work-reads"
                title="Estimated reads"
                data={report.days.map((d) => ({ day: d.day, value: d.reads }))}
              />
            </div>
            <section aria-labelledby="engagement" className="space-y-3">
              <h2 id="engagement" className="text-2xl">
                Reactions and comments (all time)
              </h2>
              <table className="text-sm" data-testid="work-engagement">
                <tbody>
                  {REACTIONS.map(([key, label]) => (
                    <tr key={key}>
                      <th scope="row" className="pe-6 text-start font-normal">
                        {label}
                      </th>
                      <td className="text-end tabular-nums">
                        {report.engagement ? formatCount(report.engagement[key] ?? 0) : "–"}
                      </td>
                    </tr>
                  ))}
                  {(
                    [
                      ["Public comments", report.comments.public],
                      ["Hidden comments", report.comments.hidden],
                      ["Marked as spam", report.comments.spam],
                    ] as const
                  ).map(([label, value]) => (
                    <tr key={label}>
                      <th scope="row" className="pe-6 text-start font-normal">
                        {label}
                      </th>
                      <td className="text-end tabular-nums">
                        {value === null ? "–" : formatCount(value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-sm">
                <Link href="/admin/comments" className="inline-flex min-h-6 items-center underline">
                  Reported comments are on the Comments page
                </Link>
              </p>
            </section>
          </>
        )}
      </div>
    </>
  );
}
