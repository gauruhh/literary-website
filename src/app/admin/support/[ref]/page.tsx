import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { StudioForm } from "@/components/admin/StudioForm";
import { Icon } from "@/components/ui/Icon";
import { ReaderLink } from "@/features/moderation/CommentItem";
import { CATEGORIES, PRIORITIES, STATUSES } from "@/features/support/categories";
import { Conversation } from "@/features/support/Conversation";
import { MESSAGE_MAX } from "@/features/support/limits";
import { requestCase } from "@/features/support/studio";
import { answerRequest, changeRequest, deleteRequest } from "@/features/support/studio-actions";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Request" };

/** One request: the conversation, an answer, and where it stands. */
export default async function RequestPage({ params }: PageProps<"/admin/support/[ref]">) {
  const viewer = await requireAdminPage();
  const { ref } = await params;
  const request = /^GAU-\d{4}-\d{5,9}$/.test(ref) ? await requestCase(ref) : null;
  if (!request) notFound();
  const { id, status, priority, category, user, reader, email } = request;
  const reachable = user !== null || email !== null;
  return (
    <>
      <AdminNav current="/admin/support" userId={viewer.userId} />
      <div className="studio-page" data-testid="support-case">
        <div>
          <Link href="/admin/support" className="studio-back">
            <Icon name="left" className="site-icon" />
            Support
          </Link>
          <header className="studio-head">
            <div>
              <h1>{CATEGORIES[category]}</h1>
              <p className="comment-facts">
                <span>{request.ref}</span>
                <span className="studio-status" data-status={status} data-testid="case-status">
                  {STATUSES[status]}
                </span>
                <span className={priority === "urgent" ? "studio-urgent" : undefined}>
                  {PRIORITIES[priority]}
                </span>
              </p>
            </div>
          </header>
        </div>
        <dl className="studio-facts">
          <dt>From</dt>
          <dd>
            {user && reader ? (
              <ReaderLink id={user} name={reader} />
            ) : email ? (
              `Guest: ${email}`
            ) : (
              "An account that has been deleted"
            )}
          </dd>
          <dt>Language</dt>
          <dd>{request.locale === "en" ? "English" : "Nepali"}</dd>
          <dt>Received</dt>
          <dd>{studioDateTime(request.created)}</dd>
        </dl>
        <section aria-labelledby="conversation" className="studio-section">
          <h2 id="conversation">Conversation</h2>
          <Conversation
            request={request}
            names={{ author: "You", reader: reader ?? (email ? "Guest" : "Sender") }}
            picture="Picture"
            date={studioDateTime}
          />
        </section>
        <section aria-labelledby="answer" className="studio-section">
          <h2 id="answer">Answer</h2>
          {reachable ? (
            <StudioForm
              action={answerRequest}
              fields={{ id }}
              label="Send the answer"
              testId="answer-request"
            >
              <div className="studio-field">
                <label htmlFor="answer-body">Your answer</label>
                <textarea
                  id="answer-body"
                  name="body"
                  rows={6}
                  required
                  maxLength={MESSAGE_MAX}
                  lang={request.locale}
                  aria-describedby="answer-hint"
                />
                <span id="answer-hint" className="studio-note">
                  The sender reads it on the site. The email only says that an answer is there.
                </span>
              </div>
              <fieldset className="studio-choices">
                <legend>After this answer</legend>
                <label>
                  <input type="radio" name="status" value="waiting" defaultChecked />
                  The sender should write back
                </label>
                <label>
                  <input type="radio" name="status" value="review" />
                  You are still working on it
                </label>
                <label>
                  <input type="radio" name="status" value="resolved" />
                  It is resolved
                </label>
              </fieldset>
            </StudioForm>
          ) : (
            <p className="studio-note">The account has been deleted; nobody can read an answer.</p>
          )}
        </section>
        <section aria-labelledby="sort" className="studio-section">
          <h2 id="sort">Status and priority</h2>
          <StudioForm
            action={changeRequest}
            fields={{ id }}
            label="Save"
            variant="secondary"
            testId="change-request"
          >
            <Choice name="status" label="Status" value={status} names={STATUSES} />
            <Choice name="priority" label="Priority" value={priority} names={PRIORITIES} />
            <Choice name="category" label="Category" value={category} names={CATEGORIES} />
            <p className="studio-note">
              The sender sees the status and the category, never the priority. A resolved request
              closes after 14 days unless they write back.
            </p>
          </StudioForm>
          <details className="studio-more">
            <summary>
              Delete this request
              <Icon name="down" className="site-icon" />
            </summary>
            <p className="studio-note">
              Only when somebody asks for their data to be deleted, or for rubbish. Otherwise a
              request goes 12 months after it was resolved.
            </p>
            <StudioForm
              action={deleteRequest}
              fields={{ id }}
              label="Delete the request"
              variant="danger"
              confirm="Delete this request for good? Its messages and pictures go with it."
            />
          </details>
        </section>
      </div>
    </>
  );
}

const Choice = ({
  name,
  label,
  value,
  names,
}: {
  name: string;
  label: string;
  value: string;
  names: Record<string, string>;
}) => (
  <div className="studio-field">
    <label htmlFor={`change-${name}`}>{label}</label>
    <select id={`change-${name}`} name={name} defaultValue={value} key={value}>
      {Object.entries(names).map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  </div>
);
