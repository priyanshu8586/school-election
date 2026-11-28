export type ResultRow = {
  position_id: string; position_name: string; winner_count: number; tie_rule: string;
  candidate_id: string; candidate_name: string; class_name: string; house_name: string | null;
  vote_count: number; rank: number; is_winner: boolean; needs_review: boolean; published: boolean;
};
export type PositionResult = {
  positionId: string; name: string; winnerCount: number; tieRule: string; totalVotes: number; needsReview: boolean;
  candidates: { id: string; name: string; className: string; house: string | null; votes: number; rank: number; winner: boolean; tied: boolean }[];
};

/** Groups flat rows by position, keeping the database's order. Counts are numbers, never strings. */
export function groupResults(rows: ResultRow[]): PositionResult[] {
  const map = new Map<string, PositionResult>();
  for (const r of rows) {
    let p = map.get(r.position_id);
    if (!p) { p = { positionId: r.position_id, name: r.position_name, winnerCount: Number(r.winner_count), tieRule: r.tie_rule, totalVotes: 0, needsReview: false, candidates: [] }; map.set(r.position_id, p); }
    const votes = Number(r.vote_count);
    p.totalVotes += votes;
    p.needsReview ||= r.needs_review;
    p.candidates.push({ id: r.candidate_id, name: r.candidate_name, className: r.class_name, house: r.house_name, votes, rank: Number(r.rank), winner: r.is_winner, tied: r.needs_review });
  }
  return [...map.values()];
}
