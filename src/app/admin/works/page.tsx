import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import {
  countByStatus,
  filterWorks,
  parseWorksFilter,
  worksHref,
  type StatusFilter,
} from "@/features/works/filter";
import { KIND_ICON, SHORT_STATUS } from "@/features/works/labels";
import { listWorks, type WorkListItem } from "@/features/works/queries";
import { KIND_LABELS, LANG_LABELS } from "@/features/works/schema";
import { WorkRowMenu } from "@/features/works/WorkRowMenu";
import { WorksFilterForm } from "@/features/works/WorksFilterForm";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDate, studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Works" };

const STATUS_NAMES: Record<StatusFilter, string> = {
  all: "All works",
  published: "Published",
  draft: "Drafts",
  changed: "Changes waiting",
};

export default async function AdminWorksPage({ searchParams }: PageProps<"/admin/works">) {
  const viewer = await requireAdminPage();
  const [works, query] = await Promise.all([listWorks(), searchParams]);
  const filter = parseWorksFilter(query);
  const counts = countByStatus(works);
  const shown = filterWorks(works, filter);
  const statuses = (Object.keys(STATUS_NAMES) as StatusFilter[]).filter(
    (status) => status !== "changed" || counts.changed > 0 || filter.status === "changed",
  );
  const filtered = worksHref(filter, { sort: "edited" }) !== "/admin/works";

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Works</h1>
            <p>Write, organise and publish.</p>
          </div>
          <Link href="/admin/works/new" className="button">
            <Icon name="plus" className="site-icon" />
            New work
          </Link>
        </header>
        {works.length === 0 ? (
          <p className="studio-note">No works yet. Your first one starts as a private draft.</p>
        ) : (
          <>
            <nav aria-label="Works by status" className="works-tabs">
              {statuses.map((status) => (
                <Link
                  key={status}
                  href={worksHref(filter, { status })}
                  aria-current={status === filter.status ? "page" : undefined}
                >
                  <strong>{counts[status]}</strong> {STATUS_NAMES[status]}
                </Link>
              ))}
            </nav>
            <WorksFilterForm
              filter={filter}
              resetHref={filtered ? "/admin/works" : null}
              icon={<Icon name="search" className="site-icon" />}
            />
            <p role="status" className="studio-note">
              {shown.length === 1 ? "1 work" : `${shown.length} works`}
              {filtered ? ` of ${works.length}` : ""}
            </p>
            {shown.length === 0 ? (
              <p>No work matches these filters.</p>
            ) : (
              <div className="works-table">
                {/* The columns' names, for the eye; every cell says its own meaning. */}
                <div className="works-columns" aria-hidden="true">
                  <span>Title</span>
                  <span>Form and language</span>
                  <span>Status</span>
                  <span>Last edited</span>
                </div>
                <ul data-testid="works">
                  {shown.map((work) => (
                    <WorkRow key={work.id} work={work} />
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

function WorkRow({ work }: { work: WorkListItem }) {
  const published = work.publication !== "draft";
  const titleId = `work-${work.id}`;
  const icon = (name: Parameters<typeof Icon>[0]["name"]) => (
    <Icon name={name} className="site-icon" />
  );
  return (
    <li data-testid="work-row">
      <Icon name={KIND_ICON[work.kind]} className="site-icon works-kind" />
      <Link
        id={titleId}
        href={`/admin/works/${work.id}`}
        lang={work.lang === "mixed" ? undefined : work.lang}
        className="studio-row-title"
      >
        {work.title}
      </Link>
      <p className="works-form">
        {KIND_LABELS[work.kind]} <span aria-hidden="true">·</span>{" "}
        <span>{LANG_LABELS[work.lang]}</span>
      </p>
      <p className="works-status">
        <span className="studio-status" data-status={work.publication}>
          {SHORT_STATUS[work.publication]}
        </span>
        {work.isProtected ? (
          <Icon name="lock" className="site-icon" label="Protected with a key" />
        ) : null}
      </p>
      <p className="works-edited">
        <span>Edited </span>
        <time dateTime={work.updatedAt} title={studioDateTime(work.updatedAt)}>
          {studioDate(work.updatedAt)}
        </time>
      </p>
      <div className="works-actions">
        {published ? (
          <a
            href={`/${work.lang === "en" ? "en" : "ne"}/works/${work.slug}`}
            aria-label="View the published page"
            aria-describedby={titleId}
            title="View the published page"
          >
            {icon("external")}
          </a>
        ) : null}
        <WorkRowMenu
          workId={work.id}
          title={work.title}
          titleId={titleId}
          published={published}
          icons={{
            dots: icon("dots"),
            eye: icon("eye"),
            history: icon("history"),
            download: icon("download"),
            lock: icon("lock"),
            archive: icon("archive"),
            trash: icon("trash"),
          }}
        />
      </div>
    </li>
  );
}
