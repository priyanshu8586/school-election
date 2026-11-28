/** Public URL of an uploaded image (random, unguessable names in a public bucket). */
export function assetUrl(path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !base) return null;
  return `${base}/storage/v1/object/public/election-assets/${path}`;
}
