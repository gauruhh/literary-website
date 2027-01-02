import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon, type IconName } from "@/components/ui/Icon";
import { siteConfig } from "@/config/site";
import { loadWeekSummary } from "@/features/analytics/dashboard";
import { formatCount } from "@/features/analytics/report";
import { BackupPanel } from "@/features/backup-status/BackupPanel";
import { readBackupState } from "@/features/backup-status/data";
import { backupWarnings } from "@/features/backup-status/state";
import { auditLabel } from "@/features/publishing/audit-labels";
import { FavouritesPanel } from "@/features/publishing/FavouritesPanel";
import { loadDashboard } from "@/features/studio/queries";
import { countByStatus, filterWorks, parseWorksFilter } from "@/features/works/filter";
import { KIND_ICON, SHORT_STATUS } from "@/features/works/labels";
import { listWorks, type WorkListItem } from "@/features/works/queries";
import { KIND_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";
import { readAnalyticsEnv } from "@/lib/env";
import { studioDateTime, studioDay, studioLongDay } from "@/lib/studio-dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The layout's title pattern reaches the pages below it, not the page beside it.
export const metadata: Metadata = {
  title: { absolute: `Dashboard · Author studio · ${siteConfig.name}` },
};

const RECENT = 4;
const QUICK_KINDS = ["poem", "story", "essay", "manga"] as const;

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

/** The request's time, read after the request has started (never during a prerender). */
async function requestTime(): Promise<number> {
  await connection();
  return Date.now();
}

/**
 * The Studio's first page (P7-7 C): where to go on writing. Every number is counted from the
 * site's own records at this moment; what is not known is said, never shown as a figure.
 */
export default async function AdminDashboardPage() {
  const viewer = await requireAdminPage();
  const supabase = await createSupabaseServerClient();
  const [{ data: claimsData }, works, data, week, backups, now] = await Promise.all([
    supabase.auth.getClaims(),
    listWorks(),
    loadDashboard(viewer.userId),
    loadWeekSummary(),
    readBackupState(),
    requestTime(),
  ]);
  const claims = claimsData?.claims as Record<string, unknown> | undefined;
  const counts = countByStatus(works);
  const unfinished = works.filter((work) => work.publication !== "published").slice(0, RECENT);
  const published = filterWorks(
    works,
    parseWorksFilter({ status: "published", sort: "published" }),
  ).slice(0, RECENT);

  const warnings =
    backups === null
      ? ["The state of the backups could not be read."]
      : backups === "missing"
        ? []
        : backupWarnings(backups, now);

  return (
    <>
      <AdminNav current="/admin" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-welcome">
          <p className="studio-date">{studioLongDay(now)}</p>
          <h1>Welcome back{data.name ? `, ${data.name}` : ""}.</h1>
          <p>What will you write today?</p>
          <div className="studio-actions">
            <Link href="/admin/works/new" className="button">
              <Icon name="plus" className="site-icon" />
              New work
            </Link>
          </div>
        </header>

        {warnings.length > 0 ? (
          <aside aria-label="Backups" className="studio-notice" data-testid="backup-warnings">
            <ul>
              {warnings.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <a href="#backups" className="studio-link">
              Backups
            </a>
          </aside>
        ) : null}

        <nav aria-label="At a glance" className="studio-counts">
          <Count
            href="/admin/works?status=published"
            icon="book"
            value={counts.published}
            label="Published"
            note={counts.changed > 0 ? `${counts.changed} with changes waiting` : undefined}
          />
          <Count
            href="/admin/works?status=draft"
            icon="pencil"
            value={counts.draft}
            label="Drafts"
          />
          <Count
            href="/admin/collections"
            icon="shelf"
            value={data.collections}
            label="Collections"
          />
          <Count
            href="/admin/comments"
            icon="comment"
            value={data.comments}
            label="Comments"
            note={
              data.reports
                ? `${data.reports} ${data.reports === 1 ? "report" : "reports"} to check`
                : undefined
            }
          />
        </nav>

        <section aria-labelledby="create-heading" className="studio-section">
          <h2 id="create-heading">Create something new</h2>
          <div className="studio-create">
            {QUICK_KINDS.map((kind) => (
              <Link key={kind} href={`/admin/works/new?kind=${kind}`}>
                <Icon name={KIND_ICON[kind]} className="site-icon" />
                {KIND_LABELS[kind]}
                <Icon name="plus" className="site-icon" />
              </Link>
            ))}
          </div>
        </section>

        <div className="studio-pair">
          <WorksSection
            id="continue"
            title="Continue writing"
            all={{ href: "/admin/works?status=draft", label: "All drafts" }}
            empty="Nothing unfinished: every work is published as it stands."
            works={unfinished}
            line={(work) =>
              `${work.publication === "draft" ? "" : `${SHORT_STATUS[work.publication]} · `}Edited ${studioDay(work.updatedAt, now)}`
            }
          />
          <WorksSection
            id="recently-published"
            title="Recently published"
            all={{ href: "/admin/works?status=published&sort=published", label: "All published" }}
            empty="Nothing is published yet."
            works={published}
            line={(work) =>
              work.publishedAt ? `Published ${studioDay(work.publishedAt, now)}` : "Published"
            }
          />
        </div>

        <section aria-labelledby="favourites-heading" className="studio-section">
          <h2 id="favourites-heading">Home favourites</h2>
          <FavouritesPanel />
        </section>

        <div className="studio-pair">
          <section aria-labelledby="visits-heading" className="studio-section">
            <SectionHead id="visits-heading" title="Readership, last 7 days">
              <Link href="/admin/analytics?days=7" className="studio-link">
                Analytics
              </Link>
            </SectionHead>
            {week === null ? (
              <p className="studio-note">The figures could not be read.</p>
            ) : !readAnalyticsEnv() && week.views === 0 ? (
              <p className="studio-note">
                Visits are not being counted yet. Counting starts when the site is hosted with its
                analytics settings.
              </p>
            ) : (
              <>
                <dl className="studio-figures">
                  <div>
                    <dt>Page views</dt>
                    <dd>{formatCount(week.views)}</dd>
                  </div>
                  <div>
                    <dt>Visitor-days</dt>
                    <dd>{formatCount(week.visitorDays)}</dd>
                  </div>
                  <div>
                    <dt>Estimated reads</dt>
                    <dd>{formatCount(week.reads)}</dd>
                  </div>
                </dl>
                <p className="studio-note">Estimates; your own visits are not counted.</p>
              </>
            )}
          </section>

          <section aria-labelledby="audit-heading" className="studio-section">
            <h2 id="audit-heading">Recent activity</h2>
            {data.activity === null ? (
              <p role="alert" className="studio-error">
                The activity record could not be loaded.
              </p>
            ) : data.activity.length === 0 ? (
              <p className="studio-note">No activity recorded yet.</p>
            ) : (
              <>
                <ul className="studio-activity">
                  {data.activity.slice(0, 5).map((entry) => (
                    <li key={entry.id}>
                      {auditLabel(entry.action)}
                      <time dateTime={entry.createdAt} className="studio-note">
                        {studioDateTime(entry.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
                <More label="Full record (last 20)">
                  <div className="studio-scroll">
                    <table className="studio-table" data-testid="audit-log">
                      <thead>
                        <tr>
                          <th scope="col">When</th>
                          <th scope="col">Action</th>
                          <th scope="col">Record</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.activity.map((entry) => (
                          <tr key={entry.id}>
                            <td>{studioDateTime(entry.createdAt)}</td>
                            <td>
                              {auditLabel(entry.action)} <code>{entry.action}</code>
                            </td>
                            <td>
                              <code>{entry.entity}</code>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </More>
              </>
            )}
          </section>
        </div>

        <section aria-labelledby="backups" className="studio-section">
          <h2 id="backups">Backups</h2>
          {backups === null || backups === "missing" ? (
            <p className="studio-note" role="status">
              {backups
                ? "Not available yet: the database update for backups (migration 29) has not been applied."
                : "It could not be read."}
            </p>
          ) : (
            <BackupPanel state={backups} now={now} />
          )}
        </section>

        <section aria-label="Secure administrator session" className="studio-section">
          <More label="Secure administrator session" icon="lock">
            <dl className="studio-facts" data-testid="session">
              <dt>Administrator role (database)</dt>
              <dd>confirmed</dd>
              <dt>Assurance level</dt>
              <dd data-testid="session-aal">
                {viewer.aal === "aal2" ? "aal2 (two-factor verified)" : viewer.aal}
              </dd>
              <dt>Role claim in access token</dt>
              <dd data-testid="session-role-claim">
                {typeof claims?.user_role === "string" ? claims.user_role : "none"}
              </dd>
              <dt>Sign-in methods</dt>
              <dd data-testid="session-amr">{authMethods(claims)}</dd>
            </dl>
          </More>
        </section>
      </div>
    </>
  );
}

function Count({
  href,
  icon,
  value,
  label,
  note,
}: {
  href: string;
  icon: IconName;
  value: number | null;
  label: string;
  note?: string | undefined;
}) {
  return (
    <Link href={href}>
      <Icon name={icon} className="site-icon" />
      <strong>{value === null ? "?" : formatCount(value)}</strong>
      <span>{label}</span>
      {value === null ? <span className="studio-alert">could not be read</span> : null}
      {note ? <span className="studio-alert">{note}</span> : null}
    </Link>
  );
}

function SectionHead({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="studio-section-head">
      <h2 id={id}>{title}</h2>
      {children}
    </div>
  );
}

function More({ label, icon, children }: { label: string; icon?: IconName; children: ReactNode }) {
  return (
    <details className="studio-more">
      <summary>
        {icon ? <Icon name={icon} className="site-icon studio-more-kind" /> : null}
        {label}
        <Icon name="down" className="site-icon" />
      </summary>
      {children}
    </details>
  );
}

function WorksSection({
  id,
  title,
  all,
  empty,
  works,
  line,
}: {
  id: string;
  title: string;
  all: { href: string; label: string };
  empty: string;
  works: WorkListItem[];
  line: (work: WorkListItem) => string;
}) {
  return (
    <section aria-labelledby={id} className="studio-section">
      <SectionHead id={id} title={title}>
        <Link href={all.href} className="studio-link">
          {all.label}
        </Link>
      </SectionHead>
      {works.length === 0 ? (
        <p className="studio-note">{empty}</p>
      ) : (
        <ul className="studio-rows">
          {works.map((work) => (
            <li key={work.id}>
              <Icon name={KIND_ICON[work.kind]} className="site-icon" />
              <div>
                <Link
                  href={`/admin/works/${work.id}`}
                  lang={work.lang === "mixed" ? undefined : work.lang}
                  className="studio-row-title"
                >
                  {work.title}
                </Link>
                <p className="studio-note">
                  {KIND_LABELS[work.kind]} · {line(work)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
