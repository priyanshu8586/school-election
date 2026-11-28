import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { isUuid } from "@/lib/security/uuid";
import ElectionDetail from "@/components/admin/ElectionDetail";
export const metadata: Metadata = { title: "Election" };
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(["election_admin", "results_manager"]);
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <ElectionDetail id={id} />;
}
