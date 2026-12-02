import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/AdminNav";
import { NewWorkForm } from "@/features/works/NewWorkForm";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New work" };

export default async function NewWorkPage() {
  const viewer = await requireAdminPage();
  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="space-y-6">
        <h1 className="font-display text-3xl">New work</h1>
        <p className="text-ink-muted">
          Poems, stories and essays are written in the editor. Chapters, manga and PDF works arrive
          in later milestones. A new work stays a private draft until you publish it.
        </p>
        <NewWorkForm />
      </div>
    </>
  );
}
