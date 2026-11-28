import { z } from "zod";
import { createSupabaseServer } from "@/lib/database/server";
import { sessionKind } from "@/lib/auth/identity";
import { limiter } from "@/lib/security/rate-limit";
import { errors, json } from "@/lib/api/response";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("enroll") }),
  z.object({ action: z.literal("verify"), factorId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }),
]);

/** Second factor for admins (TOTP). Needs a password-authenticated admin session (aal1). */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest();

  const supabase = await createSupabaseServer();
  if (!supabase) return errors.notConfigured();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return errors.unauthenticated();
  if (sessionKind(user) !== "admin") return errors.forbidden();
  if (!limiter.hit(`adm-mfa:${user.id}`, 15, 15 * 60 * 1000)) return errors.tooMany();

  const a = parsed.data;
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp?.find((f) => f.status === "verified");

  if (a.action === "status") {
    return json({ enrolled: !!verified, factorId: verified?.id ?? null });
  }

  if (a.action === "enroll") {
    if (verified) return json({ error: "Two-factor authentication is already set up." }, 409);
    // Remove abandoned, never-verified factors so enrolment can be retried.
    for (const f of factors?.totp ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app" });
    if (error || !data) return errors.server();
    return json({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: a.factorId, code: a.code });
  if (error) return json({ error: "That code was not accepted. Check your authenticator app and try again." }, 400);
  return json({ ok: true, next: "/admin" });
}
