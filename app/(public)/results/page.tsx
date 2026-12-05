import type { Metadata } from "next";
import { getCandidates, getElections, getPositions, getPublishedResults } from "@/lib/database/public";
import ElectionHeading from "@/components/public/ElectionHeading";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Results" };
export const revalidate = 30;

export default async function Results() {
  const [res, cands, positions, elections] = await Promise.all([getPublishedResults(), getCandidates(), getPositions(), getElections()]);
  const names = new Map(cands.data.map((c) => [c.candidate_id, c.full_name]));
  const pos = new Map(positions.data.map((p) => [p.id, p.name]));
  // election -> position -> rows
  const byElection = new Map<string, Map<string, typeof res.data>>();
  for (const r of res.data) {
    const m = byElection.get(r.election_id) ?? new Map<string, typeof res.data>();
    m.set(r.position_id, [...(m.get(r.position_id) ?? []), r]);
    byElection.set(r.election_id, m);
  }
  const blocks = elections.data.filter((e) => byElection.has(e.id)).map((e) => ({ e, groups: [...byElection.get(e.id)!.entries()] }));

  return (
    <div className="container section stack">
      <p className="eyebrow">Results</p>
      <h1>Election results</h1>
      {!res.configured ? <NotConnected what="Results" /> : res.error ? <Empty title={res.error} /> :
        blocks.length === 0 ? <Empty title="Results have not been published." hint="They appear here only after the school authorises publication." /> : (
          blocks.map(({ e, groups }) => (
            <section key={e.id} className="election-block stack" aria-label={e.name}>
              <ElectionHeading e={e} count={groups.length} noun="position" />
              <div className="grid cols-2">
                {groups.map(([pid, rows]) => (
                  <article className="slip reveal" key={pid}>
                    <h3 style={{ marginTop: 0, fontSize: "1.3rem" }}>{pos.get(pid) ?? "Position"}</h3>
                    <ol style={{ paddingLeft: 20 }}>
                      {rows.sort((a, b) => a.rank - b.rank).map((r) => (
                        <li key={r.candidate_id}>
                          {names.get(r.candidate_id) ?? "Candidate"}: <strong>{r.vote_count}</strong> {r.is_winner && <span className="pill-status">Winner</span>}
                        </li>
                      ))}
                    </ol>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
    </div>
  );
}
