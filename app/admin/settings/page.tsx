import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import SettingsForm from "@/components/admin/SettingsForm";
export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["super_admin"]); return <SettingsForm />; }
