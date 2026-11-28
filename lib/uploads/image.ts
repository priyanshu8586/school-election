import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { ASSET_KINDS } from "@/lib/validation/schemas";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp"]); // SVG and GIF are refused on purpose

export type AssetKind = (typeof ASSET_KINDS)[number];
export const isAssetKind = (v: unknown): v is AssetKind => typeof v === "string" && (ASSET_KINDS as readonly string[]).includes(v);

export class UploadError extends Error {}

/**
 * Validates the real file contents (not the declared type or extension), then re-encodes
 * to WebP. Re-encoding strips EXIF/GPS metadata, which matters for photos of minors, and
 * neutralises polyglot files. Output size is capped.
 */
export async function processImage(input: Buffer, kind: AssetKind): Promise<{ data: Buffer; path: string }> {
  if (input.length === 0) throw new UploadError("The file is empty.");
  if (input.length > MAX_UPLOAD_BYTES) throw new UploadError("The image is larger than 2 MB.");
  try {
    const img = sharp(input, { limitInputPixels: 25_000_000, failOn: "error" });
    const meta = await img.metadata();
    if (!meta.format || !ALLOWED.has(meta.format)) throw new UploadError("Only JPEG, PNG or WebP images are allowed.");
    const max = kind === "election-banner" ? 1600 : 800;
    const data = await img.rotate().resize({ width: max, height: max, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    return { data, path: `${kind}/${randomUUID()}.webp` };
  } catch (e) {
    if (e instanceof UploadError) throw e;
    throw new UploadError("That file is not a valid image.");
  }
}
