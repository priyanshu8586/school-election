import { z } from "zod";
import { createSupabaseServer } from "@/lib/database/server";
import { studentCodeToEmail } from "@/lib/auth/identity";
import { clientIp, limiter, LOGIN_WINDOW_MS } from "@/lib/security/rate-limit";
import { errors, json } from "@/lib/api/response";

const body = z.object({ studentId: z.string().trim().min(2).max(40), password: z.string().min(1).max(200) });
// One message for every failure so attackers cannot tell which Student IDs exist.
const FAIL = { error: "Invalid Student ID or password. If you need help, contact your school office." };

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest();
  const { studentId, password } = parsed.data;

  const ip = clientIp(req.headers);
  if (!limiter.hit(`stu-login:ip:${ip}`, 20, LOGIN_WINDOW_MS) || !limiter.hit(`stu-login:id:${studentId.toLowerCase()}`, 5, LOGIN_WINDOW_MS)) {
    return errors.tooMany();
  }

  const supabase = await createSupabaseServer();
  if (!supabase) return errors.notConfigured();

  const email = studentCodeToEmail(studentId, process.env.STUDENT_IDENTITY_DOMAIN ?? "");
  if (!email) return json(FAIL, 401);

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return json(FAIL, 401);

  const deny = async () => { await supabase.auth.signOut(); return json(FAIL, 401); };
  if (data.user.app_metadata?.kind !== "student") return deny();

  const { data: student } = await supabase
    .from("students").select("account_status,must_change_password").eq("auth_user_id", data.user.id).maybeSingle();
  if (!student || student.account_status !== "active") return deny();

  return json({ ok: true, mustChangePassword: student.must_change_password === true });
}
