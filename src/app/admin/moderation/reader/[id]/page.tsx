import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { CommentItem, EvidenceItem } from "@/features/moderation/CommentItem";
import { readerForReview } from "@/features/moderation/data";
import { DecideForm, DecisionItem } from "@/features/moderation/DecisionItem";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDate } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Reader" };

/** One reader: what they wrote, what was decided before, and a new decision. No email address. */
export default async function ReaderPage({ params }: PageProps<"/admin/moderation/reader/[id]">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  const reader = /^[0-9a-f-]{36}$/.test(id) ? await readerForReview(id) : null;
  if (!reader) notFound();
  return (
    <>
      <AdminNav current="/admin/moderation" userId={viewer.userId} />
      <div className="studio-page" data-testid="reader-case">
        <div>
          <Link href="/admin/moderation" className="studio-back">
            <Icon name="left" className="site-icon" />
            Moderation
          </Link>
          <header className="studio-head">
            <div>
              <h1>{reader.name}</h1>
              <p>Reader since {studioDate(reader.joined)}</p>
            </div>
          </header>
        </div>
        <Section id="decide" title="A new decision">
          {reader.admin ? (
            <p className="studio-note">This is your own account. It cannot be restricted.</p>
          ) : (
            <DecideForm user={reader.id} />
          )}
        </Section>
        <Section id="decisions" title="Decisions">
          <List
            items={reader.decisions.map((decision) => (
              <DecisionItem key={decision.id} decision={decision} plain />
            ))}
          />
        </Section>
        <Section id="comments" title="Newest comments">
          <List
            items={reader.comments.map((comment) => (
              <CommentItem key={comment.id} comment={comment} plain />
            ))}
          />
        </Section>
        {reader.evidence.length > 0 ? (
          <Section id="kept" title="Hidden or removed">
            <List
              items={reader.evidence.map((item) => (
                <EvidenceItem key={item.id} item={item} />
              ))}
            />
          </Section>
        ) : null}
      </div>
    </>
  );
}

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="studio-section">
    <h2 id={id}>{title}</h2>
    {children}
  </section>
);

function List({ items }: { items: ReactNode[] }) {
  if (items.length === 0) return <p className="studio-note">None so far.</p>;
  return (
    <ul className="studio-comments">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
