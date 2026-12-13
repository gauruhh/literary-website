import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { DayChart } from "@/features/analytics/DayChart";
import { EstimatesNote, ExpiryPanel, Tile } from "@/features/analytics/DashboardParts";
import { loadOverview, type WorkRow } from "@/features/analytics/dashboard";
import {
  change,
  formatChange,
  formatCount,
  formatRate,
  MIN_RATE_VIEWS,
  parsePeriod,
  parseSort,
  PERIODS,
  readThrough,
  type WorkSort,
} from "@/features/analytics/report";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Analytics" };

const PAGE_KINDS: Record<string, string> = {
  home: "Home page",
  listing: "Form listings",
  work: "Work pages (protected landing pages included)",
  chapter: "Chapter pages",
  collection: "Collection pages",
  search: "Search page",
  reading: "Protected reading pages",
};
const LANGUAGES: Record<string, string> = { ne: "नेपाली (Nepali)", en: "English" };
const SORT_LABELS: Record<WorkSort, string> = {
  views: "Views",
  reads: "Estimated reads",
  rate: "Estimated read-through",
};

const dateLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const formatDay = (iso: string) => dateLabel.format(new Date(`${iso}T00:00:00Z`));

function sortWorks(works: WorkRow[], sort: WorkSort): WorkRow[] {
  const rate = (work: WorkRow) => readThrough(work.reads, work.views, MIN_RATE_VIEWS) ?? -1;
  const key = (work: WorkRow) =>
    sort === "views" ? work.views : sort === "reads" ? work.reads : rate(work);
  return [...works].sort((a, b) => key(b) - key(a) || b.views - a.views);
}

/*
 * Phase 6 visitor analytics (plan section 1; amendments A1, A4, A6). Aggregates only, read with
 * the administrator's aal2 session at request time (never cached: the admin area is no-store).
 */
export default async function AnalyticsPage({ searchParams }: PageProps<"/admin/analytics">) {
  const viewer = await requireAdminPage();
  const query = await searchParams;
  const period = parsePeriod(query.days);
  const sort = parseSort(query.sort);
  const report = await loadOverview(period);

  return (
    <>
      <AdminNav current="/admin/analytics" userId={viewer.userId} />
      <div className="space-y-10" data-testid="analytics">
        <header className="space-y-3">
          <h1 className="font-display text-3xl">Analytics</h1>
          <EstimatesNote />
        </header>

        {report.state === "unavailable" ? (
          <p role="status" data-testid="analytics-unavailable">
            Analytics is not available yet: the analytics migration (15) has not been applied to
            this database, or it could not be read.
          </p>
        ) : (
          <>
            <nav aria-label="Period" className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-ink-muted">Period:</span>
              {PERIODS.map((option) => (
                <Link
                  key={option.days}
                  href={`/admin/analytics?days=${option.days}&sort=${sort}`}
                  aria-current={option.days === period ? "page" : undefined}
                  className="inline-flex min-h-6 items-center underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline"
                >
                  {option.label}
                </Link>
              ))}
              <a
                href={`/admin/analytics/export?days=${period}`}
                className="ms-auto inline-flex min-h-6 items-center underline"
                data-testid="analytics-csv"
              >
                Download CSV (aggregates)
              </a>
            </nav>
            <p className="text-sm text-ink-muted">
              {formatDay(report.current.from)} to {formatDay(report.current.to)} (Kathmandu days),
              compared with {formatDay(report.previous.from)} to {formatDay(report.previous.to)}.
            </p>

            {report.health.expiryLate ? (
              <p
                role="alert"
                className="border-s-4 border-danger ps-4"
                data-testid="analytics-expiry-warning"
              >
                <strong>Warning:</strong> a daily salt from {formatDay(report.health.oldestSalt!)}{" "}
                is older than two days, so expiry has not run. Opening this page has just run it;
                check that the nightly Backup workflow is still scheduled (GitHub pauses schedules
                after 60 days without repository activity).
              </p>
            ) : null}

            <section aria-labelledby="overview">
              <h2 id="overview" className="sr-only">
                Overview
              </h2>
              <dl
                className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
                data-testid="analytics-tiles"
              >
                <Tile
                  label="Page views"
                  value={formatCount(report.now.views)}
                  delta={formatChange(change(report.now.views, report.before.views))}
                />
                <Tile
                  label="Visitor-days"
                  value={formatCount(report.now.visitorDays)}
                  delta={formatChange(change(report.now.visitorDays, report.before.visitorDays))}
                  note="One visitor counted once per day: the same person on three days counts three times. Not unique visitors."
                />
                <Tile
                  label="Estimated reads"
                  value={formatCount(report.now.reads)}
                  delta={formatChange(change(report.now.reads, report.before.reads))}
                  note="The end of a text came into view, or a reader showed its last page. Not proof that it was read."
                />
                <Tile
                  label="Estimated read-through"
                  value={formatRate(readThrough(report.now.reads, report.now.readingViews))}
                  delta={`previously ${formatRate(readThrough(report.before.reads, report.before.readingViews))}`}
                  note="Estimated reads ÷ views of work, chapter and reading pages."
                />
                <Tile
                  label="New comments"
                  value={report.comments.now === null ? "–" : formatCount(report.comments.now)}
                  delta={
                    report.comments.now === null || report.comments.before === null
                      ? "unavailable"
                      : formatChange(change(report.comments.now, report.comments.before))
                  }
                />
                <Tile
                  label="New reactions"
                  value={report.reactions.now === null ? "–" : formatCount(report.reactions.now)}
                  delta={
                    report.reactions.now === null || report.reactions.before === null
                      ? "unavailable"
                      : formatChange(change(report.reactions.now, report.reactions.before))
                  }
                  note="Reactions still in place; a reaction taken back is no longer counted."
                />
              </dl>
            </section>

            <section aria-labelledby="daily" className="space-y-6">
              <h2 id="daily" className="text-2xl">
                Per day
              </h2>
              <div className="grid gap-8 xl:grid-cols-3">
                <DayChart
                  id="views"
                  title="Page views"
                  data={report.days.map((d) => ({ day: d.day, value: d.views }))}
                />
                <DayChart
                  id="visitor-days"
                  title="Visitor-days"
                  data={report.days.map((d) => ({ day: d.day, value: d.visitorDays }))}
                />
                <DayChart
                  id="reads"
                  title="Estimated reads"
                  data={report.days.map((d) => ({ day: d.day, value: d.reads }))}
                />
              </div>
            </section>

            <section aria-labelledby="works" className="space-y-4">
              <h2 id="works" className="text-2xl">
                Works
              </h2>
              <nav aria-label="Order works by" className="flex flex-wrap gap-x-4 gap-y-2">
                <span className="text-ink-muted">Order by:</span>
                {(Object.keys(SORT_LABELS) as WorkSort[]).map((option) => (
                  <Link
                    key={option}
                    href={`/admin/analytics?days=${period}&sort=${option}`}
                    aria-current={option === sort ? "page" : undefined}
                    className="inline-flex min-h-6 items-center underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline"
                  >
                    {SORT_LABELS[option]}
                  </Link>
                ))}
              </nav>
              <p className="text-sm text-ink-muted">
                Estimated read-through is shown for works with at least {MIN_RATE_VIEWS} views.
              </p>
              {report.works.length === 0 ? (
                <p className="text-ink-muted">No work was viewed in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-testid="analytics-works">
                    <thead>
                      <tr className="border-b border-parchment text-start">
                        <th scope="col" className="py-2 pe-4 text-start">
                          Work
                        </th>
                        <th scope="col" className="pe-4 text-start">
                          Form · language · access
                        </th>
                        <th scope="col" className="pe-4 text-end">
                          Views
                        </th>
                        <th scope="col" className="pe-4 text-end">
                          Visitor-days
                        </th>
                        <th scope="col" className="pe-4 text-end">
                          Estimated reads
                        </th>
                        <th scope="col" className="text-end">
                          Estimated read-through
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortWorks(report.works, sort)
                        .slice(0, 50)
                        .map((work) => (
                          <tr key={work.id} className="border-b border-parchment">
                            <th scope="row" className="py-2 pe-4 text-start font-normal">
                              <Link
                                href={`/admin/analytics/works/${work.id}?days=${period}`}
                                lang={work.lang}
                                className="inline-flex min-h-6 items-center underline"
                              >
                                {work.title}
                              </Link>
                            </th>
                            <td className="pe-4">
                              {work.kind} · {work.lang} · {work.accessLevel}
                              {work.status !== "published" ? ` · ${work.status}` : ""}
                            </td>
                            <td className="pe-4 text-end tabular-nums">
                              {formatCount(work.views)}
                            </td>
                            <td className="pe-4 text-end tabular-nums">
                              {formatCount(work.visitorDays)}
                            </td>
                            <td className="pe-4 text-end tabular-nums">
                              {formatCount(work.reads)}
                            </td>
                            <td className="text-end tabular-nums">
                              {formatRate(readThrough(work.reads, work.views, MIN_RATE_VIEWS))}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="grid gap-10 lg:grid-cols-2">
              <section aria-labelledby="referrers" className="space-y-3">
                <h2 id="referrers" className="text-2xl">
                  Referring sites
                </h2>
                <p className="text-sm text-ink-muted">
                  Host names only, for the first page of a visit from another site. Sites with fewer
                  than 5 views on a day are grouped as “other” once the day ends. Visits without a
                  referring site are not listed.
                </p>
                {report.referrers.length === 0 ? (
                  <p className="text-ink-muted">None in this period.</p>
                ) : (
                  <table className="text-sm" data-testid="analytics-referrers">
                    <thead>
                      <tr>
                        <th scope="col" className="pe-6 text-start">
                          Site
                        </th>
                        <th scope="col" className="text-end">
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ...report.referrers.filter((r) => r.host !== "other").slice(0, 10),
                        ...report.referrers.filter((r) => r.host === "other"),
                      ].map((referrer) => (
                        <tr key={referrer.host}>
                          <th scope="row" className="pe-6 text-start font-normal">
                            {referrer.host === "other" ? "Other" : referrer.host}
                          </th>
                          <td className="text-end tabular-nums">{formatCount(referrer.views)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section aria-labelledby="pages" className="space-y-3">
                <h2 id="pages" className="text-2xl">
                  Pages and interface language
                </h2>
                {report.pages.length === 0 ? (
                  <p className="text-ink-muted">None in this period.</p>
                ) : (
                  <table className="text-sm" data-testid="analytics-pages">
                    <thead>
                      <tr>
                        <th scope="col" className="pe-6 text-start">
                          Page
                        </th>
                        <th scope="col" className="pe-6 text-start">
                          Interface
                        </th>
                        <th scope="col" className="text-end">
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...report.pages]
                        .sort((a, b) => b.views - a.views)
                        .map((page) => (
                          <tr key={`${page.pageKind}:${page.locale}`}>
                            <th scope="row" className="pe-6 text-start font-normal">
                              {PAGE_KINDS[page.pageKind] ?? page.pageKind}
                            </th>
                            <td className="pe-6">{LANGUAGES[page.locale] ?? page.locale}</td>
                            <td className="text-end tabular-nums">{formatCount(page.views)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
                {report.collections.length > 0 ? (
                  <table className="text-sm" data-testid="analytics-collections">
                    <thead>
                      <tr>
                        <th scope="col" className="pe-6 text-start">
                          Collection
                        </th>
                        <th scope="col" className="text-end">
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.collections.map((collection) => (
                        <tr key={collection.id}>
                          <th scope="row" className="pe-6 text-start font-normal">
                            {collection.title}
                          </th>
                          <td className="text-end tabular-nums">{formatCount(collection.views)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </section>
            </div>

            <ExpiryPanel health={report.health} />
          </>
        )}
      </div>
    </>
  );
}
