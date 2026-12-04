import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { roleAllowed } from "@/lib/auth/identity";
import StudentsManager from "@/components/admin/StudentsManager";
export const metadata: Metadata = { title: "Students" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { admin } = await requireAdmin(["student_manager", "credential_manager", "election_admin"]);
  return <StudentsManager canManage={roleAllowed(admin.roles, ["student_manager"])} canCreatePassword={roleAllowed(admin.roles, ["credential_manager"])} />;
}
