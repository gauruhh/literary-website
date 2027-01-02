import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { describeWork } from "@/features/works/labels";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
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
      <div className="studio-page" data-testid="work-analytics">
        <header>
          <Link href={`/admin/analytics?days=${period}`} className="studio-back">
            <Icon name="left" className="site-icon" />
            All analytics
          </Link>
          <div className="studio-head">
            <div>
              <h1>
                {report.state === "ready" ? (
                  <span lang={report.work.lang === "mixed" ? undefined : report.work.lang}>
                    {report.work.title}
                  </span>
                ) : (
                  "Work analytics"
                )}
              </h1>
              {report.state === "ready" ? <p>{describeWork(report.work)}</p> : null}
            </div>
            {report.state === "ready" ? (
              <Link href={`/admin/works/${report.work.id}`} className="button button-quiet">
                Edit the work
              </Link>
            ) : null}
          </div>
        </header>
        {report.state === "unavailable" ? (
          <p role="status">
            Analytics is not available yet: the analytics migration (15) has not been applied to
            this database, or it could not be read.
          </p>
        ) : (
          <>
            <nav aria-label="Period" className="works-tabs">
              {PERIODS.map((option) => (
                <Link
                  key={option.days}
                  href={`/admin/analytics/works/${report.work.id}?days=${option.days}`}
                  aria-current={option.days === period ? "page" : undefined}
                >
                  {option.label}
                </Link>
              ))}
            </nav>
            <dl className="analytics-tiles" data-testid="work-tiles">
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
            <div className="analytics-charts">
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
            <section aria-labelledby="engagement" className="studio-section">
              <h2 id="engagement">Reactions and comments (all time)</h2>
              <table className="studio-table" data-testid="work-engagement">
                <tbody>
                  {REACTIONS.map(([key, label]) => (
                    <tr key={key}>
                      <th scope="row">{label}</th>
                      <td className="studio-number">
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
                      <th scope="row">{label}</th>
                      <td className="studio-number">{value === null ? "–" : formatCount(value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-sm">
                <Link href="/admin/comments" className="studio-link">
                  Reported comments are on the Comments page
                </Link>
              </p>
            </section>
            <EstimatesNote />
          </>
        )}
      </div>
    </>
  );
}
