import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import PositionsManager from "@/components/admin/PositionsManager";
export const metadata: Metadata = { title: "Positions" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["election_admin"]); return <PositionsManager />; }
