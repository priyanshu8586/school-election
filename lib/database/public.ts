import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Read-only data access for the PUBLIC website.
 * Uses the anon key, so Row Level Security decides what is visible
 * (non-draft elections, active positions, approved candidates, published results).
 * Never uses the service-role key. If Supabase is not configured the
 * functions return { configured: false } and pages show a "not connected" state.
 * No sample or fake data is ever substituted.
 */

export type Result<T> = { configured: boolean; error?: string; data: T };

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function run<T>(fallback: T, fn: (c: NonNullable<ReturnType<typeof client>>) => PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<Result<T>> {
  const c = client();
  if (!c) return { configured: false, data: fallback };
  try {
    const { data, error } = await fn(c);
    if (error) return { configured: true, error: "Could not load data.", data: fallback };
    return { configured: true, data: data ?? fallback };
  } catch {
    return { configured: true, error: "Could not load data.", data: fallback };
  }
}

export type PublicElection = {
  id: string; name: string; description: string | null; start_at: string; end_at: string;
  status: string; rules_text: string | null; results_visible: boolean;
};
export type PublicPosition = {
  id: string; name: string; description: string | null; winner_count: number; requires_house: boolean;
};
export type PublicCandidate = {
  candidate_id: string; election_id: string; position_id: string; full_name: string;
  class_name: string; section_name: string | null; house_id: string | null; house_name: string | null;
  house_color: string | null; photo_path: string | null; symbol_label: string | null; introduction: string | null;
  achievements: string | null; manifesto: string | null;
};
export type PublicResult = {
  election_id: string; position_id: string; candidate_id: string; vote_count: number; rank: number; is_winner: boolean;
};
export type PublicAnnouncement = { id: string; title: string; body: string; published_at: string; kind: string };

export const getElections = () =>
  run<PublicElection[]>([], (c) =>
    c.from("elections").select("id,name,description,start_at,end_at,status,rules_text,results_visible")
      .order("start_at", { ascending: false }).limit(20));

export const getPositions = () =>
  run<PublicPosition[]>([], (c) =>
    c.from("election_positions").select("id,name,description,winner_count,requires_house").order("name"));

export const getCandidates = (positionId?: string) =>
  run<PublicCandidate[]>([], (c) => {
    let q = c.from("public_candidates").select("*").limit(500);
    if (positionId) q = q.eq("position_id", positionId);
    return q;
  });

export const getCandidate = async (id: string) => {
  const r = await run<PublicCandidate[]>([], (c) => c.from("public_candidates").select("*").eq("candidate_id", id).limit(1));
  return { configured: r.configured, error: r.error, data: r.data[0] ?? null };
};

export const getPublishedResults = () =>
  run<PublicResult[]>([], (c) =>
    c.from("election_results").select("election_id,position_id,candidate_id,vote_count,rank,is_winner").order("rank"));

export const getAnnouncements = () =>
  run<PublicAnnouncement[]>([], (c) =>
    c.from("announcements").select("id,title,body,published_at,kind").order("published_at", { ascending: false }).limit(5));
