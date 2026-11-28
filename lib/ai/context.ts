/**
 * Allow-list builders. Each takes loose database rows and copies ONLY the named fields into plain text.
 * Anything not listed here (student IDs, names, emails, vote counts, candidate text) cannot reach the model.
 */
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
const when = (iso: unknown) => { const d = new Date(String(iso)); return Number.isNaN(d.getTime()) ? "unknown" : d.toISOString().slice(0, 16).replace("T", " ") + " UTC"; };

export type ElectionRow = { name?: unknown; description?: unknown; status?: unknown; start_at?: unknown; end_at?: unknown; rules_text?: unknown };
export type PositionRow = { name?: unknown; description?: unknown; winner_count?: unknown; max_votes_per_voter?: unknown };

export function electionFacts(e: ElectionRow, positions: PositionRow[] = []): string {
  const lines = [
    `Election: ${clean(e.name, 150)}`,
    `Status: ${clean(e.status, 30).replace(/_/g, " ")}`,
    `Voting window: ${when(e.start_at)} to ${when(e.end_at)}`,
  ];
  if (e.description) lines.push(`Description: ${clean(e.description, 600)}`);
  if (e.rules_text) lines.push(`Rules: ${clean(e.rules_text, 1200)}`);
  for (const p of positions.slice(0, 30)) {
    lines.push(`Position: ${clean(p.name, 100)} | winners: ${Number(p.winner_count) || 1} | votes per student: ${Number(p.max_votes_per_voter) || 1}${p.description ? ` | ${clean(p.description, 300)}` : ""}`);
  }
  return lines.join("\n");
}

export type TurnoutRow = { label?: unknown; eligible?: unknown; voted?: unknown };
export function turnoutFacts(election: string, overall: { eligible: number; voted: number }, byClass: TurnoutRow[], byPosition: TurnoutRow[]): string {
  const row = (r: TurnoutRow) => `${clean(r.label, 80)}: ${Number(r.voted) || 0} of ${Number(r.eligible) || 0} voted`;
  return [
    `Election: ${clean(election, 150)}`,
    `Overall turnout: ${overall.voted} of ${overall.eligible} eligible students`,
    "By class:", ...byClass.slice(0, 30).map(row),
    "Participation by position:", ...byPosition.slice(0, 30).map(row),
  ].join("\n");
}
