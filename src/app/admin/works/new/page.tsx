import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { KIND_ICON } from "@/features/works/labels";
import { NewWorkForm } from "@/features/works/NewWorkForm";
import { CREATABLE_KINDS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New work" };

type Kind = (typeof CREATABLE_KINDS)[number];

export default async function NewWorkPage({ searchParams }: PageProps<"/admin/works/new">) {
  const viewer = await requireAdminPage();
  const { kind } = await searchParams;
  const initialKind = CREATABLE_KINDS.find((value) => value === kind) ?? "poem";
  const icons = Object.fromEntries(
    CREATABLE_KINDS.map((value) => [
      value,
      <Icon key={value} name={KIND_ICON[value]} className="site-icon" />,
    ]),
  ) as Record<Kind, React.ReactNode>;
  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="studio-page">
        <header>
          <Link href="/admin/works" className="studio-back">
            <Icon name="left" className="site-icon" />
            Works
          </Link>
          <div className="studio-head">
            <h1>
              Create something <em>new</em>
            </h1>
          </div>
        </header>
        {/* A new key per form, so a card on the dashboard always opens its own choice. */}
        <NewWorkForm key={initialKind} initialKind={initialKind} icons={icons} />
      </div>
    </>
  );
}
