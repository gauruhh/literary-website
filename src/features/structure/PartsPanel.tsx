import { ReorderList } from "@/features/publishing/ReorderList";
import { movePart } from "./actions";
import { NewPartForm, PartForm } from "./forms";
import type { CoverOption, PartRow } from "./queries";

/** Parts of a chaptered work (plan 2.4): optional groups of chapters, each with a cover. */
export function PartsPanel({
  workId,
  parts,
  covers,
}: {
  workId: string;
  parts: PartRow[];
  covers: CoverOption[];
}) {
  return (
    <section
      aria-labelledby="parts"
      data-testid="parts-panel"
      className="space-y-4 rounded border border-parchment p-4"
    >
      <h2 id="parts" className="font-semibold">
        Parts
      </h2>
      <p className="text-sm text-ink-muted">
        Optional: group chapters into parts (for example volumes). Choose a chapter&apos;s part on
        the chapter&apos;s page. Readers see a part once one of its chapters is published.
      </p>
      <ReorderList
        items={parts.map((part) => ({
          id: part.id,
          title: part.title,
          href: `#part-${part.slug}`,
          details: <code>{part.slug}</code>,
        }))}
        move={movePart}
        fields={{ workId }}
        itemField="partId"
        label="Parts, in reading order"
        emptyText="No parts. Chapters are listed in one sequence."
        listTestId="part-list"
        rowTestId="part-row"
        messageTestId="part-reorder-message"
      />
      {parts.map((part) => (
        <div key={part.id} id={`part-${part.slug}`}>
          <PartForm workId={workId} part={part} covers={covers} />
        </div>
      ))}
      <NewPartForm workId={workId} />
    </section>
  );
}
