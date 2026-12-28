import { Icon } from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { StudioForm } from "@/components/admin/StudioForm";
import { DECISION_CLOCK } from "@/features/decisions/decision";
import type { PolicyName } from "@/features/legal/policy";
import { publishPolicy, withdrawPolicy } from "@/features/legal/studio-actions";
import { policyState, type PolicyState } from "@/features/legal/versions";
import { requireAdminPage } from "@/lib/auth/session";
import { momentIn } from "@/lib/i18n/moment";
import { today } from "@/lib/i18n/zoned";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Policies" };

const NAME: Record<PolicyName, string> = { privacy: "Privacy Policy", terms: "Terms of Use" };

/** Publishing the two policies and their history. The texts live in the site's own files. */
export default async function PoliciesPage() {
  const viewer = await requireAdminPage();
  const supabase = await createSupabaseServerClient();
  const [ready, privacy, terms] = await Promise.all([
    supabase.from("policy_versions").select("version").limit(1),
    policyState("privacy"),
    policyState("terms"),
  ]);
  return (
    <>
      <AdminNav current="/admin/policies" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Policies</h1>
            <p>
              Both stay drafts until you publish their first version, on the day the site opens. A
              published version can never be changed or removed.
            </p>
          </div>
        </header>
        {ready.error ? (
          <p role="status" className="studio-notice studio-unavailable" data-testid="unavailable">
            Not available yet: the database update for policies (migration 22) has not been applied.
          </p>
        ) : (
          <>
            <PolicySection name="privacy" state={privacy} />
            <PolicySection name="terms" state={terms} />
          </>
        )}
      </div>
    </>
  );
}

function PolicySection({ name, state }: { name: PolicyName; state: PolicyState }) {
  const { current, coming, all } = state;
  const first = all.length === 0;
  const date = (iso: string) => momentIn(iso, DECISION_CLOCK, "en").longDate;
  return (
    <section aria-labelledby={name} className="studio-section" data-testid={`policy-${name}`}>
      <div className="studio-section-head">
        <h2 id={name}>{NAME[name]}</h2>
        <span className="studio-status" data-status={current ? "published" : "draft"}>
          {current ? `Version ${current.version} applies` : "Draft, no effective date"}
        </span>
      </div>
      <p className="studio-actions">
        <a href={`/en/${name}`} className="studio-link" target="_blank" rel="noopener">
          English page
        </a>
        <a href={`/ne/${name}`} className="studio-link" target="_blank" rel="noopener">
          Nepali page
        </a>
      </p>
      {coming ? (
        <div className="studio-notice studio-unavailable">
          <p>
            Version {coming.version} is announced and takes effect on {date(coming.effectiveAt)}.
          </p>
          <StudioForm
            action={withdrawPolicy}
            fields={{ policy: name, version: coming.version }}
            label="Withdraw it"
            variant="danger"
            confirm="Withdraw this version? It never applies, and its notices disappear. Emails that were already sent stay sent."
          />
        </div>
      ) : (
        <details className="studio-more">
          <summary>
            {first ? "Publish the first version" : "Publish a new version"}
            <Icon name="down" className="site-icon" />
          </summary>
          <StudioForm
            action={publishPolicy}
            fields={{ policy: name, ...(first ? { change: "first", urgent: "" } : {}) }}
            label="Publish"
            confirm={`Publish this version of the ${NAME[name]}? It is public at once and can never be changed. ${
              first
                ? "Do this only when the site opens and both languages have been checked."
                : "For a significant change every reader gets a notice and an email."
            }`}
            testId={`publish-${name}`}
          >
            <p className="studio-note">
              Publishes the text you see on the two pages above, in both languages, without the
              draft line.
            </p>
            {first ? null : (
              <fieldset className="studio-choices">
                <legend>What kind of change?</legend>
                <label>
                  <input type="radio" name="change" value="significant" defaultChecked />
                  Significant: readers are told 14 days before
                </label>
                <label>
                  <input type="radio" name="change" value="minor" />
                  Small correction: applies at once, nobody is told
                </label>
              </fieldset>
            )}
            <div className="studio-field">
              <label htmlFor={`${name}-version`}>Version</label>
              <input
                id={`${name}-version`}
                name="version"
                required
                maxLength={7}
                defaultValue={first ? "1.0" : ""}
                aria-describedby={`${name}-version-hint`}
              />
              <span id={`${name}-version-hint`} className="studio-note">
                {first
                  ? "The first one is 1.0."
                  : `Higher than ${all[0]!.version}, for example 2.0.`}
              </span>
            </div>
            <div className="studio-field">
              <label htmlFor={`${name}-date`}>Takes effect on (Sydney)</label>
              <input
                id={`${name}-date`}
                name="effective"
                type="date"
                required
                min={today(DECISION_CLOCK)}
                defaultValue={first ? today(DECISION_CLOCK) : undefined}
              />
            </div>
            <div className="studio-field">
              <label htmlFor={`${name}-en`}>Summary in English</label>
              <textarea id={`${name}-en`} name="summaryEn" rows={3} required maxLength={2000} />
            </div>
            <div className="studio-field">
              <label htmlFor={`${name}-ne`}>Summary in Nepali</label>
              <textarea
                id={`${name}-ne`}
                name="summaryNe"
                rows={3}
                required
                maxLength={2000}
                lang="ne"
              />
            </div>
            {first ? null : (
              <div className="studio-field">
                <label htmlFor={`${name}-urgent`}>Urgent legal or security reason (optional)</label>
                <textarea
                  id={`${name}-urgent`}
                  name="urgent"
                  rows={2}
                  maxLength={500}
                  aria-describedby={`${name}-urgent-hint`}
                />
                <span id={`${name}-urgent-hint`} className="studio-note">
                  Only when 14 days cannot be waited for. It is shown on the page.
                </span>
              </div>
            )}
          </StudioForm>
        </details>
      )}
      {first ? null : (
        <ul className="studio-list" aria-label="Published versions">
          {all.map((version) => (
            <li key={version.version}>
              <Link
                href={`/en/${name}/versions/${version.version}`}
                className="studio-row-title"
                prefetch={false}
              >
                Version {version.version}
              </Link>
              <span className="studio-note">
                {date(version.effectiveAt)} ·{" "}
                {version.change === "minor"
                  ? "Small correction"
                  : version.change === "first"
                    ? "First version"
                    : version.urgent
                      ? "Significant, urgent"
                      : "Significant"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
