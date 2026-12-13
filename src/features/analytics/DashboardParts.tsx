import type { Health } from "./dashboard";
import { formatBytes, formatCount } from "./report";

/** A figure with its comparison and, where needed, its definition (A1). */
export function Tile({
  label,
  value,
  delta,
  note,
}: {
  label: string;
  value: string;
  delta: string;
  note?: string;
}) {
  return (
    <div className="space-y-1 border-t border-parchment pt-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-display text-3xl tabular-nums">{value}</dd>
      <dd className="text-sm text-ink-muted">{delta}</dd>
      {note ? <dd className="text-sm text-ink-muted">{note}</dd> : null}
    </div>
  );
}

/** What the numbers are, and are not (A1, A6). */
export function EstimatesNote() {
  return (
    <div className="max-w-prose space-y-2 text-ink-muted" data-testid="analytics-note">
      <p>
        All numbers are <strong>estimates</strong>. Visitors without JavaScript, with Do Not Track
        or Global Privacy Control, automated clients and your own visits are not counted, and the
        counting address can be sent requests directly, so counts can also be inflated.
      </p>
      <p>
        No address, user agent or account is stored. Visitors are told apart within one day only, by
        a pseudonymous identifier derived from a daily random value that is deleted after two days,
        so unique visitors over a longer period cannot be counted.
      </p>
    </div>
  );
}

const dateLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

/** Expiry and size (A4, A7). */
export function ExpiryPanel({ health }: { health: Health }) {
  return (
    <section aria-labelledby="expiry" className="space-y-3" data-testid="analytics-expiry">
      <h2 id="expiry" className="text-2xl">
        Expiry and storage
      </h2>
      <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-muted">Oldest daily salt when this page was opened</dt>
        <dd>
          {health.oldestSalt
            ? dateLabel.format(new Date(`${health.oldestSalt}T00:00:00Z`))
            : "none (no visits since the last expiry)"}
          {health.expiryLate ? " (late)" : " (kept at most two days)"}
        </dd>
        <dt className="text-ink-muted">Daily identifiers held now</dt>
        <dd>{formatCount(health.visitorRows)}</dd>
        <dt className="text-ink-muted">Days that reached the daily ceiling</dt>
        <dd>{formatCount(health.ceilingDays)}</dd>
        <dt className="text-ink-muted">Analytics tables and indexes</dt>
        <dd>{formatBytes(health.totalBytes)}</dd>
      </dl>
    </section>
  );
}
