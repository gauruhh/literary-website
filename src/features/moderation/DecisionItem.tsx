import { Icon } from "@/components/ui/Icon";
import { StudioForm } from "@/components/admin/StudioForm";
import { REPORT_CATEGORIES, REPORT_KEYS } from "@/features/comments/reports";
import { commentLang } from "@/features/comments/text";
import { LEVELS } from "@/features/decisions/decision";
import { APPEAL_MAX } from "@/features/decisions/limits";
import { answerAppeal, changeDecision, decideAccount, reopenAppeal } from "./actions";
import { ReaderLink, Time } from "./CommentItem";
import type { DecisionCase } from "./data";
import { ENDING_NAMES, EVENT_NAMES, LEVEL_NAMES, OUTCOME_NAMES } from "./labels";

/** Levels as options; `below` leaves out this one and everything stricter. */
const LevelOptions = ({ below = 6 }: { below?: number }) =>
  LEVELS.filter((level) => level < below).map((level) => (
    <option key={level} value={level}>
      {LEVEL_NAMES[level]}
    </option>
  ));

/** One decision with its appeal, what can still be done about it, and what happened before. */
export function DecisionItem({
  decision,
  plain = false,
}: {
  decision: DecisionCase;
  /** Already on this reader's page: no link to it. */
  plain?: boolean;
}) {
  const { id, level, appeal, running, how } = decision;
  const open = appeal !== null && appeal.outcome === null;
  const state = how
    ? ENDING_NAMES[how]
    : level === 1
      ? "Given"
      : running
        ? "In force"
        : ENDING_NAMES.time_over;
  return (
    <div className="studio-case" data-testid="decision-case" data-level={level}>
      <p className="comment-facts">
        <strong>{LEVEL_NAMES[level]}</strong>
        <span className="studio-status" data-status={running ? "published" : "draft"}>
          {state}
        </span>
        {open ? <span className="studio-urgent">Appeal waiting</span> : null}
      </p>
      <p className="studio-note comment-facts">
        {plain ? null : <ReaderLink id={decision.user} name={decision.reader} />}
        <span>{REPORT_CATEGORIES[decision.category]}</span>
        <span>
          Decided <Time at={decision.made} />
        </span>
        {decision.ends && running ? (
          <span>
            Ends <Time at={decision.ends} />
          </span>
        ) : null}
      </p>
      <p className="written" lang={commentLang(decision.reason)}>
        {decision.reason}
      </p>
      {appeal ? (
        <div className="studio-notice studio-unavailable">
          <p className="studio-note comment-facts">
            <strong>Appeal</strong>
            <Time at={appeal.at} />
            {appeal.reopened ? <span>Opened again</span> : null}
          </p>
          <p className="written" lang={commentLang(appeal.body)}>
            {appeal.body}
          </p>
          {appeal.outcome ? (
            <>
              <p className="studio-note">Answer: {OUTCOME_NAMES[appeal.outcome]}</p>
              <p className="written">{appeal.answer}</p>
            </>
          ) : null}
        </div>
      ) : null}
      {open ? <AnswerForm decision={decision} /> : null}
      {how === "reversed" && !appeal?.outcome ? null : (
        <details className="studio-more">
          <summary>
            Change this decision
            <Icon name="down" className="site-icon" />
          </summary>
          {running ? (
            <>
              <StudioForm
                action={changeDecision}
                fields={{ id, how: "reduce" }}
                label="Reduce it"
                variant="secondary"
                testId="reduce"
              >
                <LevelField
                  id={`reduce-${id}`}
                  label="New level, counted from the first day"
                  level={level}
                />
              </StudioForm>
              <StudioForm
                action={changeDecision}
                fields={{ id, how: "end" }}
                label="End it now"
                variant="secondary"
                confirm="End this restriction now? The decision itself stays in the history."
                testId="end"
              />
            </>
          ) : null}
          {how === "reversed" ? null : (
            <StudioForm
              action={changeDecision}
              fields={{ id, how: "reverse" }}
              label="Reverse it"
              variant="secondary"
              confirm="Reverse this decision? The reader is told that it was taken back."
              testId="reverse"
            />
          )}
          {appeal?.outcome ? (
            <StudioForm
              action={reopenAppeal}
              fields={{ id }}
              label="Open the appeal again"
              variant="secondary"
              confirm="Open this appeal again? The reader is told that you are looking at it once more."
              testId="reopen"
            >
              <div className="studio-field">
                <label htmlFor={`note-${id}`}>What is new? For your own records (optional)</label>
                <textarea id={`note-${id}`} name="note" rows={2} maxLength={1000} />
              </div>
            </StudioForm>
          ) : null}
        </details>
      )}
      <details className="studio-more">
        <summary>
          History
          <Icon name="down" className="site-icon" />
        </summary>
        <ol className="studio-history">
          {decision.events.map((event, index) => (
            <li key={index}>
              <span className="studio-note comment-facts">
                <Time at={event.at} />
                <strong>{EVENT_NAMES[event.what] ?? event.what}</strong>
              </span>
              {event.note ? <span className="written">{event.note}</span> : null}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

const LevelField = ({ id, label, level }: { id: string; label: string; level: number }) => (
  <div className="studio-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} name="level" defaultValue={level - 1}>
      <LevelOptions below={level} />
    </select>
  </div>
);

function AnswerForm({ decision: { id, level, running } }: { decision: DecisionCase }) {
  return (
    <StudioForm
      action={answerAppeal}
      fields={{ id }}
      label="Send the answer"
      confirm="Send this answer? The reader gets it in their account and by email."
      testId="answer-appeal"
    >
      <fieldset className="studio-choices">
        <legend>Your decision</legend>
        <label>
          <input type="radio" name="outcome" value="upheld" required />
          Uphold: it stays
        </label>
        {running ? (
          <label>
            <input type="radio" name="outcome" value="reduced" />
            Reduce to a lower level
          </label>
        ) : null}
        <label>
          <input type="radio" name="outcome" value="overturned" />
          Overturn: it was wrong
        </label>
      </fieldset>
      {running ? (
        <LevelField id={`level-${id}`} label="If you reduce it: the new level" level={level} />
      ) : null}
      <div className="studio-field">
        <label htmlFor={`answer-${id}`}>Answer to the reader</label>
        <textarea id={`answer-${id}`} name="answer" rows={4} required maxLength={APPEAL_MAX} />
      </div>
    </StudioForm>
  );
}

export function DecideForm({ user }: { user: string }) {
  return (
    <StudioForm
      action={decideAccount}
      fields={{ user }}
      label="Decide"
      variant="danger"
      confirm="Send this decision? It applies at once, and the reader is told in their account and by email."
      testId="decide"
    >
      <div className="studio-field">
        <label htmlFor="decide-level">What happens</label>
        <select id="decide-level" name="level" defaultValue="1">
          <LevelOptions />
        </select>
      </div>
      <div className="studio-field">
        <label htmlFor="decide-category">What it is about</label>
        <select id="decide-category" name="category" defaultValue="" required>
          <option value="" disabled>
            Choose…
          </option>
          {REPORT_KEYS.map((key) => (
            <option key={key} value={key}>
              {REPORT_CATEGORIES[key]}
            </option>
          ))}
        </select>
      </div>
      <div className="studio-field">
        <label htmlFor="decide-reason">Reason, for the reader</label>
        <textarea
          id="decide-reason"
          name="reason"
          rows={4}
          required
          maxLength={1000}
          aria-describedby="decide-reason-hint"
        />
        <span id="decide-reason-hint" className="studio-note">
          The reader reads exactly these words. Never say who reported something.
        </span>
      </div>
    </StudioForm>
  );
}
