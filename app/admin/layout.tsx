import type { Metadata } from "next";
import AppHeader from "@/components/shared/AppHeader";
import AdminNav, { type NavItem } from "@/components/admin/AdminNav";
import { getAdminContext } from "@/lib/auth/session";
import { roleAllowed, type AdminRole } from "@/lib/auth/identity";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

// Which roles may open each section (the pages and APIs enforce this again on the server).
const SECTIONS: { href: string; label: string; roles?: AdminRole[] }[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students", roles: ["student_manager", "credential_manager", "election_admin"] },
  { href: "/admin/houses", label: "Houses", roles: ["election_admin"] },
  { href: "/admin/positions", label: "Positions", roles: ["election_admin"] },
  { href: "/admin/candidates", label: "Candidates", roles: ["election_admin"] },
  { href: "/admin/elections", label: "Elections", roles: ["election_admin"] },
  { href: "/admin/results", label: "Results", roles: ["results_manager", "auditor"] },
  { href: "/admin/assistant", label: "AI assistant" },
  { href: "/admin/announcements", label: "Announcements", roles: ["election_admin"] },
  { href: "/admin/audit", label: "Audit log", roles: ["auditor"] },
  { href: "/admin/settings", label: "Settings", roles: ["super_admin"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAdminContext();
  const items: NavItem[] = ctx.ok ? SECTIONS.filter((s) => roleAllowed(ctx.admin.roles, s.roles)).map(({ href, label }) => ({ href, label })) : [];
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <AppHeader area="Election admin" home="/admin" name={ctx.ok ? ctx.admin.full_name : undefined} />
      {ctx.ok && <AdminNav items={items} />}
      <main id="main">{children}</main>
    </>
  );
}
