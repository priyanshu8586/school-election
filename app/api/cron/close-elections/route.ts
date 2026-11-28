import { timingSafeEqual } from "node:crypto";
import { createServiceClient } from "@/lib/database/service";
import { errors, json } from "@/lib/api/response";

export const dynamic = "force-dynamic";

/**
 * Closes elections whose end time has passed (voting is already refused after end_at by the
 * database; this just updates the status). Call it every few minutes from a scheduler with
 * `Authorization: Bearer $CRON_SECRET` (for example Vercel Cron). Without CRON_SECRET it is disabled.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return errors.notConfigured();
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer /, ""));
  const want = Buffer.from(secret);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return errors.unauthenticated();

  const service = createServiceClient();
  if (!service) return errors.notConfigured();
  const { data, error } = await service.rpc("close_expired_elections");
  if (error) return errors.server();
  // Retention: drop stored admin AI prompt text after 90 days (rows and hashes stay).
  const purged = await service.rpc("purge_ai_interactions", { p_days: 90 });
  return json({ closed: data ?? 0, purged: purged.error ? 0 : (purged.data ?? 0) });
}
