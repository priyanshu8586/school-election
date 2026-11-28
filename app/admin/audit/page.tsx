import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import AuditLog from "@/components/admin/AuditLog";
export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["auditor"]); return <AuditLog />; }
