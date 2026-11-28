import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import HousesManager from "@/components/admin/HousesManager";
export const metadata: Metadata = { title: "Houses" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["election_admin"]); return <HousesManager />; }
