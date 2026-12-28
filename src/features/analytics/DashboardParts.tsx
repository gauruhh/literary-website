import type { AudienceRow, Health } from "./dashboard";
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

const regions = new Intl.DisplayNames("en", { type: "region" });
const DEVICES: Record<string, string> = {
  phone: "Phones",
  tablet: "Tablets",
  desktop: "Computers",
  other: "Not known",
};

function AudienceTable({
  title,
  rows,
  testId,
  label,
}: {
  title: string;
  rows: AudienceRow[];
  testId: string;
  label: (name: string) => string;
}) {
  return rows.length === 0 ? (
    <p className="studio-note">None in this period.</p>
  ) : (
    <div className="studio-scroll">
      <table className="studio-table" data-testid={testId}>
        <thead>
          <tr>
            <th scope="col">{title}</th>
            <th scope="col" className="studio-number">
              Views
            </th>
            <th scope="col" className="studio-number">
              Visitor-days
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row">{label(row.name)}</th>
              <td className="studio-number">{formatCount(row.views)}</td>
              <td className="studio-number">{formatCount(row.visitorDays)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Countries and kinds of device: totals only, never both together or with a page (migration 23). */
export function Audience({
  audience,
}: {
  audience: Record<"country" | "device", AudienceRow[]> | null;
}) {
  return (
    <div className="studio-pair" data-testid="analytics-audience">
      <section aria-labelledby="countries" className="studio-section">
        <h2 id="countries">Countries</h2>
        {audience ? (
          <>
            <p className="studio-note">
              As the hosting service reports them, by country only. Countries with fewer than 5
              views on a day are grouped as “Other or not known”.
            </p>
            <AudienceTable
              title="Country"
              rows={audience.country}
              testId="analytics-countries"
              label={(name) =>
                name === "other" ? "Other or not known" : (regions.of(name) ?? name)
              }
            />
          </>
        ) : (
          <p className="studio-note">Not available yet: migration 23 has not been applied.</p>
        )}
      </section>
      <section aria-labelledby="devices" className="studio-section">
        <h2 id="devices">Phones, tablets and computers</h2>
        {audience ? (
          <>
            <p className="studio-note">
              Told apart by what the browser says about itself; nothing else about the device is
              kept.
            </p>
            <AudienceTable
              title="Device"
              rows={audience.device}
              testId="analytics-devices"
              label={(name) => DEVICES[name] ?? name}
            />
          </>
        ) : (
          <p className="studio-note">Not available yet: migration 23 has not been applied.</p>
        )}
      </section>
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
        or Global Privacy Control, automated clients and your own visits are not counted, nor is
        anyone who has not agreed to optional analytics, and the counting address can be sent
        requests directly, so counts can also be inflated.
      </p>
      <p>
        No address, browser description or account is stored; of the country and the kind of device
        only daily totals are kept. Visitors are told apart within one day only, by a pseudonymous
        identifier derived from a daily random value that is deleted after two days, so unique
        visitors over a longer period cannot be counted.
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
