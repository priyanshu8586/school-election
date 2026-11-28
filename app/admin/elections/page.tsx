import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import ElectionsManager from "@/components/admin/ElectionsManager";
export const metadata: Metadata = { title: "Elections" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["election_admin"]); return <ElectionsManager />; }
