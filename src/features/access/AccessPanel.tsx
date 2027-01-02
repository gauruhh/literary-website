"use client";

import { useId, useState } from "react";
import { question } from "@/components/admin/question";
import { adminStyles } from "@/components/admin/styles";
import { useStudioAction } from "@/components/admin/use-studio-action";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import type { ActionState } from "@/features/publishing/actions";
import { useHydrated } from "@/lib/react/use-hydrated";
import {
  changeAccessKey,
  revokeAccessGrant,
  revokeAccessKey,
  setAccessLevel,
  setUnlockPaused,
} from "./admin-actions";
import {
  KEY_MAX_BYTES,
  KEY_MIN_CHARS,
  KEY_PROBLEM_MESSAGES,
  keyCounts,
  keyProblem,
} from "./key-rules";
import type { WorkAccess } from "./queries";

/*
 * The administrator's access controls on a work's page (Phase 5 C7). The key is typed twice,
 * with character and byte counts (a Devanagari character takes 3 bytes), and is never shown
 * again after saving: the fields are cleared and nothing echoes it back.
 */

type Target = { workId: string; slug: string; title: string | null };

function Outcome({ state }: { state: ActionState }) {
  return state.error ? (
    <p role="alert" className="studio-error">
      {state.error}
    </p>
  ) : (
    <p role="status" className="studio-note">
      {state.done ?? ""}
    </p>
  );
}

function Hidden({ target }: { target: Target }) {
  return (
    <>
      <input type="hidden" name="workId" value={target.workId} />
      <input type="hidden" name="slug" value={target.slug} />
    </>
  );
}

/** Two key fields with live counts and the first rule the key breaks. */
function KeyFields({ target, testId }: { target: Target; testId: string }) {
  const [key, setKey] = useState("");
  const [shown, setShown] = useState(false);
  const id = useId();
  const counts = keyCounts(key);
  const problem = key ? keyProblem(key, { slug: target.slug, title: target.title }) : null;
  return (
    <div className="space-y-3 text-sm" data-testid={testId}>
      <div>
        <label htmlFor={`${id}-key`} className="font-medium">
          New key
        </label>
        <input
          id={`${id}-key`}
          name="key"
          type={shown ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          aria-describedby={`${id}-counts ${id}-rules`}
          className={adminStyles.field}
          data-testid="key"
        />
        <p id={`${id}-counts`} className="mt-1 text-ink-muted" data-testid="key-counts">
          {counts.chars} characters (at least {KEY_MIN_CHARS}) · {counts.bytes} of {KEY_MAX_BYTES}{" "}
          bytes
        </p>
        <p id={`${id}-rules`} className="text-ink-muted">
          Case-sensitive. Use a different key for each work. Devanagari characters take 3 bytes
          each, so an all-Devanagari key has at most 24 characters.
        </p>
        {problem ? (
          <p className="font-medium text-danger" data-testid="key-problem">
            {KEY_PROBLEM_MESSAGES[problem]}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor={`${id}-again`} className="font-medium">
          The same key again
        </label>
        <input
          id={`${id}-again`}
          name="keyAgain"
          type={shown ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          className={adminStyles.field}
          data-testid="key-again"
        />
      </div>
      <label className="inline-flex min-h-6 items-center gap-2">
        <input
          type="checkbox"
          checked={shown}
          onChange={(event) => setShown(event.target.checked)}
        />
        Show the key while typing
      </label>
    </div>
  );
}

function ProtectForm({ target }: { target: Target }) {
  const [state, action, pending, keep] = useStudioAction(setAccessLevel);
  const hydrated = useHydrated();
  return (
    // Remounted after a success (key), so the typed key does not stay in the fields.
    <form
      action={action}
      ref={keep}
      className="space-y-3"
      data-testid="protect-form"
      key={state.done ?? ""}
    >
      <Hidden target={target} />
      <input type="hidden" name="level" value="protected" />
      <KeyFields target={target} testId="protect-key" />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acknowledge" className="mt-1" data-testid="acknowledge" />
        <span>
          I understand that copies made while this work was public (in browsers, archives or by
          readers) cannot be recalled.
        </span>
      </label>
      <button type="submit" className={adminStyles.primary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Make protected"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

function SimpleForm({
  target,
  action: serverAction,
  fields,
  label,
  pendingLabel,
  style,
  testId,
  note,
  ask,
}: {
  target: Target;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  fields?: Record<string, string>;
  label: string;
  pendingLabel: string;
  style: string;
  testId: string;
  note?: string;
  /** Asked before the change is sent. */
  ask: string;
}) {
  const [state, action, pending] = useStudioAction(serverAction);
  const hydrated = useHydrated();
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    question(ask, label, style === adminStyles.danger),
  );
  return (
    <form action={action} onSubmit={onSubmit} className="space-y-2" data-testid={testId}>
      {confirmDialog}
      <Hidden target={target} />
      {Object.entries(fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {note ? <p className="studio-note">{note}</p> : null}
      <button type="submit" className={style} disabled={pending || !hydrated}>
        {pending ? pendingLabel : label}
      </button>
      <Outcome state={state} />
    </form>
  );
}

function ChangeKeyForm({ target }: { target: Target }) {
  const [state, action, pending, keep] = useStudioAction(changeAccessKey);
  const hydrated = useHydrated();
  return (
    <form
      action={action}
      ref={keep}
      className="space-y-3"
      data-testid="change-key-form"
      key={state.done ?? ""}
    >
      <Hidden target={target} />
      <KeyFields target={target} testId="change-key" />
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Change the key"}
      </button>
      <p className="studio-note">Everyone who has access loses it at once and needs the new key.</p>
      <Outcome state={state} />
    </form>
  );
}

export function AccessPanel({
  target,
  access,
  formatDate,
  recentAlert,
}: {
  target: Target;
  access: WorkAccess;
  /** Dates formatted on the server (the panel never formats them itself). */
  formatDate: Record<string, string>;
  /** A guessing alert in the last 24 hours (decided on the server). */
  recentAlert: boolean;
}) {
  return (
    <section
      aria-labelledby="access-heading"
      className="studio-section"
      data-testid="access-panel"
      data-level={access.level}
    >
      <h2 id="access-heading">Access</h2>
      {access.level === "public" ? (
        <>
          <p className="text-sm">
            <strong>Public.</strong> Anyone can read this work without an account.
          </p>
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Make this work protected</summary>
            <div className="mt-3 space-y-2">
              <p className="text-ink-muted">
                It stays in the catalogue with its title, cover and your description. Only signed-in
                readers with a confirmed email who enter its key can read it, comment or react.
              </p>
              <ProtectForm target={target} />
            </div>
          </details>
        </>
      ) : (
        <>
          <p className="text-sm" data-testid="access-summary">
            <strong>Protected.</strong>{" "}
            {access.hasKey
              ? `A key is set${access.keySetAt ? ` (${formatDate[access.keySetAt] ?? ""})` : ""}. ${access.activeGrants} ${access.activeGrants === 1 ? "reader has" : "readers have"} access.`
              : "No key is set: nobody can unlock it until you set one."}
            {access.paused ? " New unlocks are paused." : ""}
          </p>
          {recentAlert ? (
            <p
              role="alert"
              className="rounded border border-danger p-3 text-sm"
              data-testid="access-alert"
            >
              Many wrong keys were tried for this work recently (last alert{" "}
              {formatDate[access.lastAlertAt!] ?? ""}). Consider changing the key or pausing new
              unlocks. Readers who already have access are not affected.
            </p>
          ) : null}
          <ChangeKeyForm target={target} />
          <div className="flex flex-wrap gap-6">
            {access.hasKey ? (
              <SimpleForm
                target={target}
                action={setUnlockPaused}
                fields={{ paused: access.paused ? "false" : "true" }}
                label={access.paused ? "Allow new unlocks" : "Pause new unlocks"}
                pendingLabel="Saving…"
                style={adminStyles.secondary}
                testId="pause-form"
                ask={
                  access.paused
                    ? "Allow new unlocks? Signed-in readers with the key can open this work again."
                    : "Pause new unlocks? Readers who already have access keep it; nobody new can unlock."
                }
              />
            ) : null}
            {access.hasKey ? (
              <SimpleForm
                target={target}
                action={revokeAccessKey}
                label="Revoke the key"
                pendingLabel="Revoking…"
                style={adminStyles.danger}
                testId="revoke-key-form"
                ask="Revoke the key? Every reader loses access at once, and nobody can unlock until you set a new key."
              />
            ) : null}
            <SimpleForm
              target={target}
              action={setAccessLevel}
              fields={{ level: "public" }}
              label="Make public"
              pendingLabel="Saving…"
              style={adminStyles.secondary}
              testId="make-public-form"
              ask="Make this work public? Everyone will be able to read it without a key, and all grants end."
              note="Everyone will be able to read it; all grants end."
            />
          </div>
          <div>
            <h3 className="font-medium">Readers with access</h3>
            {access.grants.length === 0 ? (
              <p className="studio-note">Nobody has unlocked this work yet.</p>
            ) : (
              <ul className="mt-2 space-y-2" data-testid="access-grants">
                {access.grants.map((grant) => (
                  <li key={grant.userId} className="flex flex-wrap items-center gap-3 text-sm">
                    <span>{grant.name || "(no display name)"}</span>
                    <span className="text-ink-muted">
                      {formatDate[grant.grantedAt] ?? ""}
                      {grant.current ? "" : " · ended by a key change"}
                    </span>
                    {grant.current ? (
                      <SimpleForm
                        target={target}
                        action={revokeAccessGrant}
                        fields={{ userId: grant.userId }}
                        label="Revoke"
                        pendingLabel="Revoking…"
                        style={adminStyles.small}
                        testId="revoke-grant-form"
                        ask={`Revoke access for ${grant.name || "this reader"}? They can unlock again while they know the current key.`}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 studio-note">
              A reader whose access you revoke can unlock again while they know the current key. To
              keep someone out, change the key.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
