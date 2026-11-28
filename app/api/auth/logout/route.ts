import { createSupabaseServer } from "@/lib/database/server";
import { json } from "@/lib/api/response";

export async function POST() {
  const supabase = await createSupabaseServer();
  if (supabase) await supabase.auth.signOut();
  return json({ ok: true });
}
