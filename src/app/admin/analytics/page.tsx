import type { Metadata } from "next";
import Link from "next/link";
import { describeWork } from "@/features/works/labels";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { DayChart } from "@/features/analytics/DayChart";
import { Audience, EstimatesNote, ExpiryPanel, Tile } from "@/features/analytics/DashboardParts";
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
      <div className="studio-page" data-testid="analytics">
        <header className="studio-head">
          <h1>Analytics</h1>
          {report.state === "ready" ? (
            <a
              href={`/admin/analytics/export?days=${period}`}
              className="button button-quiet"
              data-testid="analytics-csv"
            >
              <Icon name="download" className="site-icon" />
              Download CSV
            </a>
          ) : null}
        </header>

        {report.state === "unavailable" ? (
          <p role="status" data-testid="analytics-unavailable">
            Analytics is not available yet: the analytics migration (15) has not been applied to
            this database, or it could not be read.
          </p>
        ) : (
          <>
            <nav aria-label="Period" className="works-tabs">
              {PERIODS.map((option) => (
                <Link
                  key={option.days}
                  href={`/admin/analytics?days=${option.days}&sort=${sort}`}
                  aria-current={option.days === period ? "page" : undefined}
                >
                  {option.label}
                </Link>
              ))}
            </nav>
            <p className="studio-note">
              {formatDay(report.current.from)} to {formatDay(report.current.to)} (Kathmandu days),
              compared with {formatDay(report.previous.from)} to {formatDay(report.previous.to)}.
            </p>

            {report.health.expiryLate ? (
              <p role="alert" className="studio-notice" data-testid="analytics-expiry-warning">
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
              <dl className="analytics-tiles" data-testid="analytics-tiles">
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

            <section aria-labelledby="daily" className="studio-section">
              <h2 id="daily">Per day</h2>
              <div className="analytics-charts">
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

            <section aria-labelledby="works" className="studio-section">
              <h2 id="works">Works</h2>
              <nav aria-label="Order works by" className="works-tabs">
                {(Object.keys(SORT_LABELS) as WorkSort[]).map((option) => (
                  <Link
                    key={option}
                    href={`/admin/analytics?days=${period}&sort=${option}`}
                    aria-current={option === sort ? "page" : undefined}
                  >
                    {SORT_LABELS[option]}
                  </Link>
                ))}
              </nav>
              <p className="studio-note">
                Estimated read-through is shown for works with at least {MIN_RATE_VIEWS} views.
              </p>
              {report.works.length === 0 ? (
                <p className="studio-note">No work was viewed in this period.</p>
              ) : (
                <div className="studio-scroll">
                  <table className="studio-table" data-testid="analytics-works">
                    <thead>
                      <tr>
                        <th scope="col">Work</th>
                        <th scope="col">Form · language · access</th>
                        <th scope="col" className="studio-number">
                          Views
                        </th>
                        <th scope="col" className="studio-number">
                          Visitor-days
                        </th>
                        <th scope="col" className="studio-number">
                          Estimated reads
                        </th>
                        <th scope="col" className="studio-number">
                          Estimated read-through
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortWorks(report.works, sort)
                        .slice(0, 50)
                        .map((work) => (
                          <tr key={work.id}>
                            <th scope="row">
                              <Link
                                href={`/admin/analytics/works/${work.id}?days=${period}`}
                                lang={work.lang === "mixed" ? undefined : work.lang}
                                className="studio-link"
                              >
                                {work.title}
                              </Link>
                            </th>
                            <td>
                              {describeWork(work)}
                              {work.status !== "published" ? ` · ${work.status}` : ""}
                            </td>
                            <td className="studio-number">{formatCount(work.views)}</td>
                            <td className="studio-number">{formatCount(work.visitorDays)}</td>
                            <td className="studio-number">{formatCount(work.reads)}</td>
                            <td className="studio-number">
                              {formatRate(readThrough(work.reads, work.views, MIN_RATE_VIEWS))}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="studio-pair">
              <section aria-labelledby="referrers" className="studio-section">
                <h2 id="referrers">Referring sites</h2>
                <p className="studio-note">
                  Host names only, for the first page of a visit from another site. Sites with fewer
                  than 5 views on a day are grouped as “other” once the day ends. Visits without a
                  referring site are not listed.
                </p>
                {report.referrers.length === 0 ? (
                  <p className="studio-note">None in this period.</p>
                ) : (
                  <table className="studio-table" data-testid="analytics-referrers">
                    <thead>
                      <tr>
                        <th scope="col">Site</th>
                        <th scope="col" className="studio-number">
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
                          <th scope="row">{referrer.host === "other" ? "Other" : referrer.host}</th>
                          <td className="studio-number">{formatCount(referrer.views)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section aria-labelledby="pages" className="studio-section">
                <h2 id="pages">Pages and interface language</h2>
                {report.pages.length === 0 ? (
                  <p className="studio-note">None in this period.</p>
                ) : (
                  <table className="studio-table" data-testid="analytics-pages">
                    <thead>
                      <tr>
                        <th scope="col">Page</th>
                        <th scope="col">Interface</th>
                        <th scope="col" className="studio-number">
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...report.pages]
                        .sort((a, b) => b.views - a.views)
                        .map((page) => (
                          <tr key={`${page.pageKind}:${page.locale}`}>
                            <th scope="row">{PAGE_KINDS[page.pageKind] ?? page.pageKind}</th>
                            <td>{LANGUAGES[page.locale] ?? page.locale}</td>
                            <td className="studio-number">{formatCount(page.views)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
                {report.collections.length > 0 ? (
                  <table className="studio-table" data-testid="analytics-collections">
                    <thead>
                      <tr>
                        <th scope="col">Collection</th>
                        <th scope="col" className="studio-number">
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.collections.map((collection) => (
                        <tr key={collection.id}>
                          <th scope="row">{collection.title}</th>
                          <td className="studio-number">{formatCount(collection.views)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </section>
            </div>

            <Audience audience={report.audience} />

            <EstimatesNote />
            <ExpiryPanel health={report.health} />
          </>
        )}
      </div>
    </>
  );
}
