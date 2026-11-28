import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/database/server";
import { sessionKind } from "@/lib/auth/identity";
import MfaPanel from "./MfaPanel";

export const metadata: Metadata = { title: "Two-factor authentication" };
export const dynamic = "force-dynamic";

export default async function Mfa() {
  const supabase = await createSupabaseServer();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user || sessionKind(user) !== "admin") redirect("/admin/login");
  const { data: aal } = await supabase!.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect("/admin");
  return (
    <div className="container section" style={{ maxWidth: 480 }}>
      <p className="eyebrow">Security check</p>
      <h1>Two-factor authentication</h1>
      <MfaPanel />
    </div>
  );
}
