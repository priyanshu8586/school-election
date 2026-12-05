import type { PublicElection } from "@/lib/database/public";

/** Heading that starts one election's block on the public Candidates, Positions and Results pages. */
export default function ElectionHeading({ e, count, noun }: { e: PublicElection; count: number; noun: string }) {
  return (
    <header className="election-head">
      <h2>{e.name}</h2>
      <span className="stamp">{e.status.replace(/_/g, " ")}</span>
      <span className="muted">{count} {noun}{count === 1 ? "" : "s"}</span>
    </header>
  );
}
