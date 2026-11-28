import { guard, json } from "@/lib/api/admin";
import { errors } from "@/lib/api/response";
import { createServiceClient, ASSET_BUCKET } from "@/lib/database/service";
import { isAssetKind, MAX_UPLOAD_BYTES, processImage, UploadError } from "@/lib/uploads/image";
import { clientIp, limiter } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/** Image upload for candidate photos, house logos, position icons and banners. */
export async function POST(req: Request) {
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  if (!limiter.hit(`upload:${g.ctx.user.id}:${clientIp(req.headers)}`, 60, 15 * 60 * 1000)) return errors.tooMany();

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) return json({ error: "The image is larger than 2 MB." }, 413);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (!(file instanceof File) || !isAssetKind(kind)) return errors.badRequest();

  try {
    const { data, path } = await processImage(Buffer.from(await file.arrayBuffer()), kind);
    const service = createServiceClient();
    if (!service) return errors.notConfigured();
    const { error } = await service.storage.from(ASSET_BUCKET).upload(path, data, { contentType: "image/webp", upsert: false, cacheControl: "31536000" });
    if (error) return errors.server();
    return json({ path }, 201);
  } catch (e) {
    if (e instanceof UploadError) return json({ error: e.message }, 400);
    return errors.server();
  }
}
