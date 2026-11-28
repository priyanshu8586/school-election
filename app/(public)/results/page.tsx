import type { Metadata } from "next";
import { getCandidates, getElections, getPositions, getPublishedResults } from "@/lib/database/public";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Results" };
export const revalidate = 30;

export default async function Results() {
  const [res, cands, positions, elections] = await Promise.all([getPublishedResults(), getCandidates(), getPositions(), getElections()]);
  const names = new Map(cands.data.map((c) => [c.candidate_id, c.full_name]));
  const pos = new Map(positions.data.map((p) => [p.id, p.name]));
  const elec = new Map(elections.data.map((e) => [e.id, e.name]));
  const groups = new Map<string, typeof res.data>();
  for (const r of res.data) {
    const k = `${r.election_id}|${r.position_id}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <div className="container section stack">
      <p className="eyebrow">Results</p>
      <h1>Election results</h1>
      {!res.configured ? <NotConnected what="Results" /> : res.error ? <Empty title={res.error} /> :
        groups.size === 0 ? <Empty title="Results have not been published." hint="They appear here only after the school authorises publication." /> : (
          <div className="grid cols-2">
            {[...groups.entries()].map(([k, rows]) => {
              const [eid, pid] = k.split("|");
              return (
                <article className="slip" key={k}>
                  <span className="stamp">{elec.get(eid) ?? "Election"}</span>
                  <h2 style={{ marginTop: 12, fontSize: "1.3rem" }}>{pos.get(pid) ?? "Position"}</h2>
                  <ol style={{ paddingLeft: 20 }}>
                    {rows.sort((a, b) => a.rank - b.rank).map((r) => (
                      <li key={r.candidate_id}>
                        {names.get(r.candidate_id) ?? "Candidate"}: <strong>{r.vote_count}</strong> {r.is_winner && <span className="pill-status">Winner</span>}
                      </li>
                    ))}
                  </ol>
                </article>
              );
            })}
          </div>
        )}
    </div>
  );
}
