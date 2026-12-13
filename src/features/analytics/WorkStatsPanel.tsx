import Link from "next/link";
import { loadWorkSummary } from "./dashboard";
import { formatCount } from "./report";

/** The last 30 days of one work on its admin page (FR-16; Phase 6). Estimates, aggregates only. */
export async function WorkStatsPanel({ workId }: { workId: string }) {
  const summary = await loadWorkSummary(workId);
  return (
    <section
      aria-labelledby="work-stats"
      className="space-y-2 border-t border-parchment pt-4"
      data-testid="work-stats-panel"
    >
      <h2 id="work-stats" className="text-xl">
        Readership, last 30 days (estimates)
      </h2>
      {summary ? (
        <p>
          {formatCount(summary.views)} views · {formatCount(summary.visitorDays)} visitor-days ·{" "}
          {formatCount(summary.reads)} estimated reads ·{" "}
          <Link
            href={`/admin/analytics/works/${workId}`}
            className="inline-flex min-h-6 items-center underline"
          >
            Details
          </Link>
        </p>
      ) : (
        <p className="text-ink-muted">Analytics is not available yet.</p>
      )}
    </section>
  );
}
