import type { Metadata } from "next";
import Shell from "@/components/shared/Shell";
import ThemeToggle from "@/components/shared/ThemeToggle";
import LogoutButton from "@/components/shared/LogoutButton";
import type { ShellItem } from "@/components/shared/SideNav";
import type { IconName } from "@/components/shared/Icon";
import { getAdminContext } from "@/lib/auth/session";
import { roleAllowed, type AdminRole } from "@/lib/auth/identity";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

// Which roles may open each section (the pages and APIs enforce this again on the server).
const SECTIONS: { href: string; label: string; icon: IconName; roles?: AdminRole[] }[] = [
  { href: "/admin", label: "Overview", icon: "home" },
  { href: "/admin/students", label: "Students", icon: "users", roles: ["student_manager", "credential_manager", "election_admin"] },
  { href: "/admin/houses", label: "Houses", icon: "flag", roles: ["election_admin"] },
  { href: "/admin/positions", label: "Positions", icon: "trophy", roles: ["election_admin"] },
  { href: "/admin/candidates", label: "Candidates", icon: "person", roles: ["election_admin"] },
  { href: "/admin/elections", label: "Elections", icon: "ballot", roles: ["election_admin"] },
  { href: "/admin/results", label: "Results", icon: "chart", roles: ["results_manager", "auditor"] },
  { href: "/admin/assistant", label: "AI assistant", icon: "sparkle" },
  { href: "/admin/announcements", label: "Announcements", icon: "megaphone", roles: ["election_admin"] },
  { href: "/admin/audit", label: "Audit log", icon: "shield", roles: ["auditor"] },
  { href: "/admin/settings", label: "Settings", icon: "sliders", roles: ["super_admin"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAdminContext();
  const items: ShellItem[] = ctx.ok ? SECTIONS.filter((x) => roleAllowed(ctx.admin.roles, x.roles)).map(({ href, label, icon }) => ({ href, label, icon })) : [];
  return (
    <Shell
      brand="Election admin"
      home="/admin"
      items={items}
      note="Run the election fairly. Keep every vote secret."
      actions={<>
        {ctx.ok && <span className="who">{ctx.admin.full_name}</span>}
        <ThemeToggle />
        {ctx.ok && <LogoutButton redirectTo="/admin/login" />}
      </>}
    >
      {children}
    </Shell>
  );
}
