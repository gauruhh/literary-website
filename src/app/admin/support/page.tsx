import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { commentLang } from "@/features/comments/text";
import { CATEGORIES, PRIORITIES, STATUSES } from "@/features/support/categories";
import {
  filterHref,
  parseFilter,
  VIEWS,
  type SupportFilter,
  type SupportView,
} from "@/features/support/filter";
import {
  isLastStep,
  isQuietStep,
  QUIET,
  quietLines,
  quietName,
  type QuietStep,
} from "@/features/support/quiet";
import { listRequests, type SupportCase } from "@/features/support/studio";
import { waiting } from "@/features/moderation/data";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Support" };

/**
 * Requests for help (owner, 2026-12-28): urgent ones first, then the one that waits longest.
 * Those that wait too long are pointed out above the list: privacy requests after 7, 14 and 21 days,
 * the others after 30, 60 and 90 days without news (2026-12-29, 2026-12-30).
 */
export default async function SupportPage({ searchParams }: PageProps<"/admin/support">) {
  const viewer = await requireAdminPage();
  const filter = parseFilter(await searchParams);
  const [list, { support: counts }] = await Promise.all([listRequests(filter), waiting()]);
  return (
    <>
      <AdminNav current="/admin/support" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Support</h1>
            <p>Requests for help from readers and guests, and your answers.</p>
          </div>
        </header>
        {counts ? <Quiet counts={counts} /> : null}
        {list ? (
          <Requests filter={filter} items={list.items} more={list.more} />
        ) : (
          <p role="status" className="studio-notice studio-unavailable" data-testid="unavailable">
            Not available yet: the database update for support (migration 25) has not been applied.
          </p>
        )}
      </div>
    </>
  );
}

/** What has had no news, by what is asked of the administrator. */
function Quiet({ counts }: { counts: Parameters<typeof quietLines>[0] }) {
  const lines = quietLines(counts);
  if (lines.length === 0) return null;
  return (
    <section aria-labelledby="quiet" className="studio-section" data-testid="quiet-requests">
      <h2 id="quiet">Open requests that wait too long</h2>
      <ul className="studio-list">
        {lines.map(({ step, count }) => (
          <li key={step}>
            <Link
              href={`/admin/support?view=quiet&quiet=${step}`}
              className="studio-row-title"
              prefetch={false}
            >
              {count} {count === 1 ? "request" : "requests"}: {quietName(step)}
            </Link>
            <span className={isLastStep(step) ? "studio-urgent" : "studio-note"}>
              {QUIET[step].ask}
            </span>
          </li>
        ))}
      </ul>
      <p className="studio-note">
        Nothing closes by itself because time has passed. Privacy, legal matters, disputes and
        appeals are looked at one by one. For a privacy request a law may set an earlier date than
        these reminders: that date comes first.
      </p>
    </section>
  );
}

function Requests({
  filter,
  items,
  more,
}: {
  filter: SupportFilter;
  items: SupportCase[];
  more: boolean;
}) {
  const filtered =
    filter.category !== null ||
    filter.priority !== null ||
    filter.quiet !== null ||
    filter.find !== "";
  return (
    <>
      <nav aria-label="Requests" className="works-tabs">
        {(Object.keys(VIEWS) as SupportView[]).map((view) => (
          <Link
            key={view}
            href={filterHref(filter, { view, find: "", quiet: null })}
            aria-current={view === filter.view && !filter.find ? "page" : undefined}
            prefetch={false}
          >
            {VIEWS[view]}
          </Link>
        ))}
      </nav>
      <FilterForm filter={filter} filtered={filtered} />
      {items.length === 0 ? (
        <p className="studio-note" role="status">
          {filtered ? "No request matches." : "No requests here."}
        </p>
      ) : (
        <ul className="studio-comments" data-testid="requests">
          {items.map((request) => (
            <li key={request.id}>
              <RequestRow request={request} />
            </li>
          ))}
        </ul>
      )}
      {filter.page > 0 || more ? (
        <nav aria-label="Pages" className="studio-actions">
          {filter.page > 0 ? (
            <Link
              href={filterHref(filter, { page: filter.page - 1 })}
              className="button button-quiet"
              prefetch={false}
            >
              Previous
            </Link>
          ) : null}
          {more ? (
            <Link
              href={filterHref(filter, { page: filter.page + 1 })}
              className="button button-quiet"
              prefetch={false}
            >
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

function RequestRow({ request }: { request: SupportCase }) {
  const { priority, status, first, reader, email, quiet } = request;
  return (
    <div className="studio-case" data-testid="request-row" data-priority={priority}>
      <p className="comment-facts">
        <Link href={`/admin/support/${request.ref}`} className="studio-row-title" prefetch={false}>
          {CATEGORIES[request.category]}
        </Link>
        <span className={priority === "urgent" ? "studio-urgent" : "studio-note"}>
          {PRIORITIES[priority]}
        </span>
        <span className="studio-status" data-status={status}>
          {STATUSES[status]}
        </span>
        {isQuietStep(quiet) ? (
          <span className={isLastStep(quiet) ? "studio-urgent" : "studio-note"} data-testid="quiet">
            {request.quiet_days} days {QUIET[quiet].privacy ? "since it arrived" : "without news"}.{" "}
            {QUIET[quiet].ask}
            {request.individual ? ", one by one" : ""}
          </span>
        ) : null}
      </p>
      <p className="written" lang={commentLang(first ?? "")}>
        {first}
      </p>
      <p className="studio-note comment-facts">
        <span>{request.ref}</span>
        <span>{reader ?? (email ? "Guest" : "Deleted account")}</span>
        <time dateTime={request.last}>{studioDateTime(request.last)}</time>
      </p>
    </div>
  );
}

/** A plain form: it works before the page's script has arrived. */
function FilterForm({ filter, filtered }: { filter: SupportFilter; filtered: boolean }) {
  const select = (
    name: "category" | "priority" | "quiet",
    label: string,
    names: Record<string, string>,
  ) => (
    <label>
      <span>{label}</span>
      <select name={name} defaultValue={filter[name] ?? ""} key={filter[name]}>
        <option value="">All</option>
        {Object.entries(names).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <form action="/admin/support" className="works-filter" role="search">
      {filter.view === "open" ? null : <input type="hidden" name="view" value={filter.view} />}
      <div className="works-search">
        <label htmlFor="find">Reference number</label>
        <input
          id="find"
          name="find"
          type="search"
          defaultValue={filter.find}
          key={filter.find}
          placeholder="GAU-2026-00125 or 125"
          maxLength={30}
        />
        <button type="submit" aria-label="Search">
          <Icon name="search" className="site-icon" />
        </button>
      </div>
      {select("category", "Category", CATEGORIES)}
      {select("priority", "Priority", PRIORITIES)}
      {select(
        "quiet",
        "Waiting too long",
        Object.fromEntries(
          Object.keys(QUIET).map((days) => [days, quietName(Number(days) as QuietStep)]),
        ),
      )}
      <p className="studio-actions">
        <button type="submit" className="button button-quiet">
          Filter
        </button>
        {filtered ? (
          <Link
            href={filterHref(filter, { category: null, priority: null, quiet: null, find: "" })}
            className="studio-link"
            prefetch={false}
          >
            Show all again
          </Link>
        ) : null}
      </p>
    </form>
  );
}
