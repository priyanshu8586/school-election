import { vi } from "vitest";

export type FakeOpts = {
  user?: { id: string; app_metadata?: Record<string, unknown> } | null;
  signInError?: boolean;
  signInUser?: { id: string; app_metadata?: Record<string, unknown> } | null;
  student?: Record<string, unknown> | null;
  admin?: Record<string, unknown> | null;
  election?: Record<string, unknown>;
  aal?: "aal1" | "aal2";
  rpc?: (fn: string, args: Record<string, unknown>) => { data?: unknown; error?: { code?: string; message: string } | null };
};

/** Minimal stand-in for the Supabase server client, enough to drive auth logic. */
export function fakeSupabase(o: FakeOpts = {}) {
  const signOut = vi.fn(async () => ({ error: null }));
  const table = (name: string) => ({
    select: () => {
      const chain: { eq: () => typeof chain; neq: () => typeof chain; in: () => typeof chain; order: () => typeof chain; limit: () => typeof chain; maybeSingle: () => Promise<{ data: unknown }> } = {
        eq: () => chain, neq: () => chain, in: () => chain, order: () => chain, limit: () => chain,
        maybeSingle: async () => ({ data: name === "students" ? (o.student ?? null) : name === "elections" ? (o.election ?? { name: "E", status: "voting_closed" }) : (o.admin ?? null) }),
      };
      return chain;
    },
  });
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => ({ data: null, error: null, ...(o.rpc?.(fn, args) ?? {}) }));
  const client = {
    rpc,
    auth: {
      getUser: async () => ({ data: { user: o.user ?? null } }),
      signInWithPassword: async () => (o.signInError ? { data: { user: null }, error: { message: "bad" } } : { data: { user: o.signInUser ?? null }, error: null }),
      signOut,
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: o.aal ?? "aal1" } }) },
    },
    from: (name: string) => table(name),
  };
  return { client, signOut, rpc };
}

export const jsonReq = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
