import { Icon, type IconName } from "@/components/ui/Icon";
import { SignOutButton } from "@/features/admin-auth/components";
import { RecoveryOwnerGuard } from "./RecoveryOwnerGuard";
import { StudioMenu } from "./StudioMenu";

const LINKS = [
  { href: "/admin", label: "Dashboard", icon: "grid" },
  { href: "/admin/works", label: "Works", icon: "book" },
  { href: "/admin/collections", label: "Collections", icon: "shelf" },
  { href: "/admin/media", label: "Media", icon: "picture" },
  { href: "/admin/comments", label: "Comments", icon: "comment" },
  { href: "/admin/analytics", label: "Analytics", icon: "chart" },
  { href: "/admin/trash", label: "Trash", icon: "trash" },
] as const satisfies readonly { href: string; label: string; icon: IconName }[];

/**
 * The Studio's navigation, rendered by each signed-in page after its own access check (P7-7 C):
 * a column beside the page on wide screens, one button that opens the same list on narrow ones.
 * The page's content follows it as the next element (the grid in studio.css).
 */
export function AdminNav({
  current,
  userId,
}: {
  current: (typeof LINKS)[number]["href"];
  /** The signed-in aal2 administrator (owner of local recovery copies). */
  userId: string;
}) {
  return (
    <>
      <StudioMenu
        current={current}
        links={LINKS.map(({ href, label, icon }) => ({
          href,
          label,
          icon: <Icon name={icon} className="site-icon" />,
        }))}
        openIcon={<Icon name="menu" className="site-icon" />}
        closeIcon={<Icon name="close" className="site-icon" />}
      >
        <SignOutButton
          userId={userId}
          className="studio-sign-out"
          icon={<Icon name="signOut" className="site-icon" />}
        />
      </StudioMenu>
      <RecoveryOwnerGuard userId={userId} />
    </>
  );
}
