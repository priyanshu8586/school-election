export function json(data: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
export const errors = {
  badRequest: () => json({ error: "Invalid request." }, 400),
  unauthenticated: () => json({ error: "Not signed in." }, 401),
  forbidden: () => json({ error: "You do not have permission to do this." }, 403),
  tooMany: () => json({ error: "Too many attempts. Please wait a few minutes and try again." }, 429),
  notConfigured: () => json({ error: "The service is not configured." }, 503),
  server: () => json({ error: "Something went wrong. Please try again." }, 500),
};
