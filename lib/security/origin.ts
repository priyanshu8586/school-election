/**
 * CSRF defence for cookie-authenticated mutating requests: the Origin header
 * (or, failing that, Referer) must match this site. Requests with neither header
 * are rejected, because browsers always send Origin on cross-site POSTs.
 */
export function isSameOrigin(headers: { get(name: string): string | null }, allowedOrigins: string[]): boolean {
  const origin = headers.get("origin");
  let source = origin;
  if (!source) {
    const ref = headers.get("referer");
    if (!ref) return false;
    try { source = new URL(ref).origin; } catch { return false; }
  }
  return allowedOrigins.includes(source);
}

export function allowedOrigins(env: Record<string, string | undefined>, requestHost?: string | null): string[] {
  const list: string[] = [];
  if (env.APP_BASE_URL) {
    try { list.push(new URL(env.APP_BASE_URL).origin); } catch { /* ignore invalid value */ }
  }
  if (process.env.NODE_ENV !== "production" && requestHost) {
    list.push(`http://${requestHost}`);
  }
  return list;
}

export const isMutating = (method: string) => !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
