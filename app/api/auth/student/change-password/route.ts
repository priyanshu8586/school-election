import { z } from "zod";
import { getStudentContext, denial } from "@/lib/auth/session";
import { clientIp, limiter, LOGIN_WINDOW_MS } from "@/lib/security/rate-limit";
import { errors, json } from "@/lib/api/response";
import { createServiceClient } from "@/lib/database/service";
import { forgetPassword } from "@/lib/students/vault";

const body = z.object({ password: z.string().min(10).max(128) });

export async function POST(req: Request) {
  const ctx = await getStudentContext();
  if (!ctx.ok) return denial(ctx);
  if (!limiter.hit(`stu-pw:${ctx.user.id}:${clientIp(req.headers)}`, 5, LOGIN_WINDOW_MS)) return errors.tooMany();

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Choose a password with at least 10 characters." }, 400);

  const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return json({ error: "That password could not be used. Try a longer or less common one." }, 400);

  const { error: rpcError } = await ctx.supabase.rpc("complete_password_change");
  if (rpcError) return errors.server();
  // The student chose their own password, so the stored copy is stale: remove it.
  const service = createServiceClient();
  if (service) await forgetPassword(service, ctx.student.id);
  return json({ ok: true });
}
