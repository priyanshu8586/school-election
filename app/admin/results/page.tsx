import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import ResultsManager from "@/components/admin/ResultsManager";
export const metadata: Metadata = { title: "Results" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["results_manager", "auditor"]); return <ResultsManager />; }
