import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import AnnouncementsManager from "@/components/admin/AnnouncementsManager";
export const metadata: Metadata = { title: "Announcements" };
export const dynamic = "force-dynamic";
export default async function Page() { await requireAdmin(["election_admin"]); return <AnnouncementsManager />; }
