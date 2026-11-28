import { z } from "zod";
import { createSupabaseServer } from "@/lib/database/server";
import { clientIp, limiter, LOGIN_WINDOW_MS } from "@/lib/security/rate-limit";
import { errors, json } from "@/lib/api/response";

const body = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(200) });
const FAIL = { error: "Invalid email or password." };

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest();
  const { email, password } = parsed.data;

  if (!limiter.hit(`adm-login:ip:${clientIp(req.headers)}`, 10, LOGIN_WINDOW_MS) || !limiter.hit(`adm-login:id:${email}`, 5, LOGIN_WINDOW_MS)) {
    return errors.tooMany();
  }

  const supabase = await createSupabaseServer();
  if (!supabase) return errors.notConfigured();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return json(FAIL, 401);

  const deny = async () => { await supabase.auth.signOut(); return json(FAIL, 401); };
  if (data.user.app_metadata?.kind !== "admin") return deny();

  const { data: admin } = await supabase.from("admins").select("is_active").eq("auth_user_id", data.user.id).maybeSingle();
  if (!admin?.is_active) return deny();

  // Password accepted. Admin access still needs the second factor (aal2).
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return json({ ok: true, next: aal?.currentLevel === "aal2" ? "/admin" : "/admin/mfa" });
}
