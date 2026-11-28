import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import CandidatesManager from "@/components/admin/CandidatesManager";
export const metadata: Metadata = { title: "Candidates" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["election_admin"]); return <CandidatesManager />; }
