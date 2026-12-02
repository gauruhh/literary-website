import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { listWorks } from "@/features/works/queries";
import { KIND_LABELS, LANG_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Works" };

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export default async function AdminWorksPage() {
  const viewer = await requireAdminPage();
  const works = await listWorks();

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-3xl">Works</h1>
          <Link
            href="/admin/works/new"
            className="inline-flex min-h-11 items-center rounded bg-ink px-5 font-medium text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text"
          >
            New work
          </Link>
        </div>
        {works.length === 0 ? (
          <p className="text-ink-muted">No works yet.</p>
        ) : (
          <table className="w-full text-left text-sm" data-testid="works">
            <thead className="text-ink-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Title
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Form
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Language
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Status
                </th>
                <th scope="col" className="py-2 font-medium">
                  Last edited (UTC)
                </th>
              </tr>
            </thead>
            <tbody>
              {works.map((work) => (
                <tr key={work.id} className="border-t border-parchment">
                  <td className="py-2 pr-4">
                    <Link
                      href={`/admin/works/${work.id}`}
                      lang={work.lang === "mixed" ? undefined : work.lang}
                      className="text-base underline underline-offset-4"
                    >
                      {work.title}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{KIND_LABELS[work.kind]}</td>
                  <td className="py-2 pr-4">{LANG_LABELS[work.lang]}</td>
                  <td className="py-2 pr-4">{work.status}</td>
                  <td className="py-2">{dateTime.format(new Date(work.updatedAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
