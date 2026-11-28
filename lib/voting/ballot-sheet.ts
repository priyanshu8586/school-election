import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type SheetCandidate = {
  candidate_id: string; full_name: string; class_name: string; section_name: string | null;
  house_name: string | null; house_color: string | null; photo_path: string | null;
  symbol_label: string | null; introduction: string | null;
};
export type SheetPosition = {
  id: string; name: string; description: string | null; max_votes_per_voter: number;
  requires_house: boolean; voted: boolean; candidates: SheetCandidate[];
};
export type BallotSheet = {
  elections: { id: string; name: string; start_at: string; end_at: string }[];
  election: { id: string; name: string; start_at: string; end_at: string } | null;
  positions: SheetPosition[];
  completed: number;
  total: number;
};

/**
 * Everything a student needs to vote, read through the student's own session (RLS applies).
 * Eligibility comes from the student's own authorization rows via my_vote_status(), which
 * returns only {position, voted?}. It never returns, and this function never reads, who or
 * what anyone chose: ballot tables are not reachable from here.
 */
export async function loadBallotSheet(sb: SupabaseClient, electionId?: string | null, now = new Date()): Promise<BallotSheet> {
  const empty: BallotSheet = { elections: [], election: null, positions: [], completed: 0, total: 0 };

  const { data: open, error } = await sb.from("elections").select("id,name,start_at,end_at").eq("status", "voting_open").order("start_at");
  if (error) throw error;
  const elections = (open ?? []).filter((e) => new Date(e.start_at) <= now && now < new Date(e.end_at));
  if (!elections.length) return empty;
  const election = elections.find((e) => e.id === electionId) ?? elections[0];

  const { data: status, error: sErr } = await sb.rpc("my_vote_status", { p_election: election.id });
  if (sErr) throw sErr;
  const votedBy = new Map<string, boolean>((status ?? []).map((r: { position_id: string; voted: boolean }) => [r.position_id, r.voted]));
  if (!votedBy.size) return { ...empty, elections, election };

  const ids = [...votedBy.keys()];
  const [pos, cands] = await Promise.all([
    sb.from("election_positions").select("id,name,description,max_votes_per_voter,requires_house,is_active").in("id", ids).eq("is_active", true).order("name"),
    sb.from("public_candidates")
      .select("candidate_id,position_id,full_name,class_name,section_name,house_name,house_color,photo_path,symbol_label,introduction")
      .eq("election_id", election.id).in("position_id", ids),
  ]);
  if (pos.error) throw pos.error;
  if (cands.error) throw cands.error;

  const positions: SheetPosition[] = (pos.data ?? []).map((p) => ({
    id: p.id, name: p.name, description: p.description, max_votes_per_voter: p.max_votes_per_voter, requires_house: p.requires_house,
    voted: votedBy.get(p.id) === true,
    // Explicit whitelist: only these fields ever reach a student, whatever the query returns.
    candidates: (cands.data ?? []).filter((c) => c.position_id === p.id).map((c): SheetCandidate => ({
      candidate_id: c.candidate_id, full_name: c.full_name, class_name: c.class_name, section_name: c.section_name,
      house_name: c.house_name, house_color: c.house_color, photo_path: c.photo_path,
      symbol_label: c.symbol_label, introduction: c.introduction,
    })),
  }));
  return { elections, election, positions, completed: positions.filter((p) => p.voted).length, total: positions.length };
}
