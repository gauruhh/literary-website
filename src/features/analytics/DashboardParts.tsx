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
    <div>
      <dt>{label}</dt>
      <dd className="analytics-value">{value}</dd>
      <dd className="studio-note">{delta}</dd>
      {note ? <dd className="studio-note">{note}</dd> : null}
    </div>
  );
}

/** What the numbers are, and are not (A1, A6). */
export function EstimatesNote() {
  return (
    <section
      aria-labelledby="about-numbers"
      className="studio-section"
      data-testid="analytics-note"
    >
      <h2 id="about-numbers">About these numbers</h2>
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
    </section>
  );
}

const dateLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

/** Expiry and size (A4, A7). */
export function ExpiryPanel({ health }: { health: Health }) {
  return (
    <section aria-labelledby="expiry" className="studio-section" data-testid="analytics-expiry">
      <h2 id="expiry">Expiry and storage</h2>
      <dl className="studio-facts">
        <dt>Oldest daily salt when this page was opened</dt>
        <dd>
          {health.oldestSalt
            ? dateLabel.format(new Date(`${health.oldestSalt}T00:00:00Z`))
            : "none (no visits since the last expiry)"}
          {health.expiryLate ? " (late)" : " (kept at most two days)"}
        </dd>
        <dt>Daily identifiers held now</dt>
        <dd>{formatCount(health.visitorRows)}</dd>
        <dt>Days that reached the daily ceiling</dt>
        <dd>{formatCount(health.ceilingDays)}</dd>
        <dt>Analytics tables and indexes</dt>
        <dd>{formatBytes(health.totalBytes)}</dd>
      </dl>
    </section>
  );
}
