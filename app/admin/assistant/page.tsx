import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import AssistantTools from "@/components/admin/AssistantTools";
export const metadata: Metadata = { title: "AI assistant" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(); return <AssistantTools />; }
