import { Icon } from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { StudioForm } from "@/components/admin/StudioForm";
import { REPORT_CATEGORIES } from "@/features/comments/reports";
import { CommentItem, EvidenceItem, FlagItem } from "@/features/moderation/CommentItem";
import { allowEmail } from "@/features/moderation/actions";
import { barredState, listCases, waiting, type Listed } from "@/features/moderation/data";
import { DecisionItem } from "@/features/moderation/DecisionItem";
import { ENDING_NAMES, LEVEL_NAMES, OUTCOME_NAMES } from "@/features/moderation/labels";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Moderation" };

const VIEWS = {
  overview: "Overview",
  reports: "Reports",
  flags: "Flagged activity",
  restrictions: "Restrictions",
  appeals: "Appeals",
  history: "History",
} as const;
type View = keyof typeof VIEWS;
type Counts = NonNullable<Awaited<ReturnType<typeof waiting>>["moderation"]>;

const href = (view: View, page = 0) => {
  const query = new URLSearchParams({
    ...(view === "overview" ? {} : { view }),
    ...(page > 0 ? { page: String(page + 1) } : {}),
  }).toString();
  return `/admin/moderation${query ? `?${query}` : ""}`;
};

/**
 * Moderation (owner, 2026-12-28; design docs/plans/four-batches-design.md, section 5): what
 * readers reported, what the site noticed, and what the author decided. Nothing here happens by
 * itself: a report or a flag never restricts anyone.
 */
export default async function ModerationPage({ searchParams }: PageProps<"/admin/moderation">) {
  const viewer = await requireAdminPage();
  const query = await searchParams;
  const view: View =
    typeof query.view === "string" && Object.hasOwn(VIEWS, query.view)
      ? (query.view as View)
      : "overview";
  const asked = Math.trunc(Number(query.page ?? 1));
  const page = asked >= 1 && asked <= 1000 ? asked - 1 : 0;
  const { moderation: counts } = await waiting();
  const number: Partial<Record<View, number>> = counts
    ? {
        reports: counts.reports,
        flags: counts.flags,
        restrictions: counts.restricted,
        appeals: counts.appeals,
      }
    : {};
  return (
    <>
      <AdminNav current="/admin/moderation" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Moderation</h1>
            <p>
              Reports and flags only ask for your attention. What happens to a comment or an account
              is your decision.
            </p>
          </div>
        </header>
        {counts === null ? (
          <p role="status" className="studio-notice studio-unavailable" data-testid="unavailable">
            Not available yet: the database update for moderation (migration 24) has not been
            applied. Until then, reports are on the page Comments.
          </p>
        ) : (
          <>
            <nav aria-label="Moderation" className="works-tabs">
              {(Object.keys(VIEWS) as View[]).map((key) => (
                <Link
                  key={key}
                  href={href(key)}
                  aria-current={key === view ? "page" : undefined}
                  prefetch={false}
                >
                  {number[key] === undefined ? null : <strong>{number[key]}</strong>} {VIEWS[key]}
                </Link>
              ))}
            </nav>
            {view === "overview" ? (
              <Overview counts={counts} />
            ) : view === "history" ? (
              <History page={page} />
            ) : (
              <Cases view={view} page={page} />
            )}
          </>
        )}
      </div>
    </>
  );
}

function Overview({ counts }: { counts: Counts }) {
  const lines = [
    {
      view: "flags",
      count: counts.urgent,
      one: "serious report",
      many: "serious reports",
      urgent: true,
    },
    { view: "reports", count: counts.reports, one: "reported comment", many: "reported comments" },
    { view: "flags", count: counts.flags, one: "flagged activity", many: "flagged activities" },
    { view: "appeals", count: counts.appeals, one: "appeal to answer", many: "appeals to answer" },
  ] as const;
  const open = lines.filter(({ count }) => count > 0);
  return (
    <section aria-labelledby="waiting" className="studio-section">
      <h2 id="waiting">{open.length === 0 ? "Nothing is waiting" : "Waiting for you"}</h2>
      {open.length === 0 ? null : (
        <ul className="studio-list" data-testid="moderation-overview">
          {open.map((line, index) => (
            <li key={index}>
              <Link href={href(line.view)} className="studio-row-title" prefetch={false}>
                {line.count} {line.count === 1 ? line.one : line.many}
              </Link>
              {"urgent" in line ? <span className="studio-urgent">Look at this first</span> : null}
            </li>
          ))}
        </ul>
      )}
      <p className="studio-note">
        {counts.restricted === 0
          ? "No account is restricted now."
          : counts.restricted === 1
            ? "One account is restricted now."
            : `${counts.restricted} accounts are restricted now.`}
      </p>
      <details className="studio-more">
        <summary>
          How moderation works here
          <Icon name="down" className="site-icon" />
        </summary>
        <div className="studio-explain">
          <p>
            The site flags an account when three readers report it within 24 hours, when it writes
            ten comments in a minute or the same one three times in five minutes, and when it sends
            ten reports within 24 hours. A comment reported as serious may be hidden until you have
            looked at it.
          </p>
          <p>
            There are five levels: a warning, no comments for 24 hours or for 7 days, suspension for
            30 days or for good. You may skip levels for something serious. Every decision can be
            reduced, ended or reversed, and the reader can appeal once.
          </p>
        </div>
      </details>
    </section>
  );
}

async function Cases({
  view,
  page,
}: {
  view: "reports" | "flags" | "restrictions" | "appeals";
  page: number;
}) {
  if (view === "reports") {
    const { items, more } = shown(await listCases(view, page));
    return (
      <Listing view={view} page={page} more={more} empty="No open reports.">
        {items.map((comment) => (
          <CommentItem key={comment.id} comment={comment} />
        ))}
      </Listing>
    );
  }
  if (view === "flags") {
    const { items, more } = shown(await listCases(view, page));
    return (
      <Listing view={view} page={page} more={more} empty="Nothing is flagged.">
        {items.map((flag) => (
          <FlagItem key={flag.id} flag={flag} />
        ))}
      </Listing>
    );
  }
  const { items, more } = shown(await listCases(view, page));
  return (
    <>
      <Listing
        view={view}
        page={page}
        more={more}
        empty={view === "appeals" ? "No appeal is waiting." : "No account is restricted."}
      >
        {items.map((decision) => (
          <DecisionItem key={decision.id} decision={decision} />
        ))}
      </Listing>
      {view === "restrictions" && page === 0 ? <KeptBack /> : null}
    </>
  );
}

/** Addresses of permanently suspended accounts after their deletion (migration 28). */
async function KeptBack() {
  const state = await barredState();
  if (!state) return null;
  return (
    <section aria-labelledby="kept-back" className="studio-section" data-testid="kept-back">
      <h2 id="kept-back">Deleted accounts that were suspended for good</h2>
      <p>
        {state.ready
          ? `For 12 months after such an account is deleted, its email address cannot be used to register again. The address itself is not kept. ${state.active === 1 ? "One address is" : `${state.active} addresses are`} kept back now.`
          : "Switched off: nothing is kept and nobody is refused until you have set its secret key, after the professional privacy review."}
      </p>
      {state.ready ? (
        <StudioForm
          action={allowEmail}
          label="Allow this address again"
          variant="secondary"
          testId="allow-email"
        >
          <div className="studio-field">
            <label htmlFor="allow-email">Email address</label>
            <input id="allow-email" name="email" type="email" autoComplete="off" required />
          </div>
        </StudioForm>
      ) : null}
    </section>
  );
}
const shown = <T,>(list: { items: T[]; more: boolean } | null) =>
  list ?? { items: [], more: false };

/** Every decision; what comments said that were taken away; and what is left of deleted accounts. */
async function History({ page }: { page: number }) {
  const [decisions, kept, archive] = await Promise.all([
    listCases("history", page).then(shown),
    listCases("evidence", page).then(shown),
    page === 0 ? listCases("archive") : null,
  ]);
  return (
    <>
      <section aria-labelledby="decisions" className="studio-section">
        <h2 id="decisions">Decisions</h2>
        <List empty="No decision has been made yet.">
          {decisions.items.map((decision) => (
            <DecisionItem key={decision.id} decision={decision} />
          ))}
        </List>
      </section>
      <section aria-labelledby="kept" className="studio-section">
        <h2 id="kept">Comments you hid or removed</h2>
        <p className="studio-note">
          Kept for 90 days, longer only while a restriction, report or appeal of this account is
          open, and deleted together with the account.
        </p>
        <List empty="None.">
          {kept.items.map((item) => (
            <EvidenceItem key={item.id} item={item} />
          ))}
        </List>
      </section>
      {archive && archive.items.length > 0 ? <Archive items={archive.items} /> : null}
      <Pages view="history" page={page} more={decisions.more || kept.more} />
    </>
  );
}

const Archive = ({ items }: { items: Listed<"archive">["items"] }) => (
  <section aria-labelledby="archive" className="studio-section">
    <h2 id="archive">Cases of deleted accounts</h2>
    <p className="studio-note">Kept for 90 days, without a name, an account or any text.</p>
    <ul className="studio-list">
      {items.map((one, index) => (
        <li key={index}>
          {one.month.slice(0, 7)} · {LEVEL_NAMES[one.level]} · {REPORT_CATEGORIES[one.category]} ·{" "}
          {ENDING_NAMES[one.how] ?? one.how}
          {one.appeal ? ` · Appeal: ${OUTCOME_NAMES[one.appeal]}` : ""}
        </li>
      ))}
    </ul>
  </section>
);

function Listing({
  view,
  page,
  more,
  empty,
  children,
}: {
  view: View;
  page: number;
  more: boolean;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <section aria-label={VIEWS[view]} className="studio-section">
      <List empty={empty}>{children}</List>
      <Pages view={view} page={page} more={more} />
    </section>
  );
}

function List({ children, empty }: { children: ReactNode[]; empty: string }) {
  if (children.length === 0) return <p className="studio-note">{empty}</p>;
  return (
    <ul className="studio-comments" data-testid="cases">
      {children.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function Pages({ view, page, more }: { view: View; page: number; more: boolean }) {
  if (page === 0 && !more) return null;
  return (
    <nav aria-label="Pages" className="studio-actions">
      {page > 0 ? (
        <Link href={href(view, page - 1)} className="button button-quiet" prefetch={false}>
          Previous
        </Link>
      ) : null}
      {more ? (
        <Link href={href(view, page + 1)} className="button button-quiet" prefetch={false}>
          Next
        </Link>
      ) : null}
    </nav>
  );
}
