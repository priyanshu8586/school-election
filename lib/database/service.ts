import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role client. BYPASSES Row Level Security, so it is used only for the few
 * operations that cannot run as the signed-in user, and only AFTER the route has
 * verified the caller's admin role:
 *   - creating / updating Supabase Auth users (student accounts, password resets)
 *   - writing image files to Storage
 * It must never touch the ballot tables. Never import this from client code.
 */
export function createServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Secret used to derive the password-vault key when PASSWORD_VAULT_KEY is not set. */
export const vaultSecret = (): string | undefined => process.env.PASSWORD_VAULT_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

export const ASSET_BUCKET = "election-assets";
