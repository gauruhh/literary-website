import Link from "next/link";
import { SignOutButton } from "@/features/admin-auth/components";
import { RecoveryOwnerGuard } from "./RecoveryOwnerGuard";

const LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/works", label: "Works" },
  { href: "/admin/collections", label: "Collections" },
  { href: "/admin/media", label: "Media" },
  { href: "/admin/comments", label: "Comments" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/trash", label: "Trash" },
] as const;

/** Navigation for signed-in admin pages (each page renders it after its own access check). */
export function AdminNav({
  current,
  userId,
}: {
  current: (typeof LINKS)[number]["href"];
  /** The signed-in aal2 administrator (owner of local recovery copies). */
  userId: string;
}) {
  return (
    <nav aria-label="Admin" className="mb-8 flex flex-wrap items-center justify-between gap-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={link.href === current ? "page" : undefined}
              className="inline-flex min-h-6 items-center underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
      <RecoveryOwnerGuard userId={userId} />
      <SignOutButton userId={userId} />
    </nav>
  );
}
