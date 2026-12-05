import type { Metadata } from "next";
import Link from "next/link";
import { getCandidates, getElections, getPositions } from "@/lib/database/public";
import ElectionHeading from "@/components/public/ElectionHeading";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Positions" };
export const revalidate = 60;

export default async function Positions() {
  const [pos, cands, elections] = await Promise.all([getPositions(), getCandidates(), getElections()]);
  const byId = new Map(pos.data.map((p) => [p.id, p]));

  // A position belongs to an election once it has approved candidates in that election.
  const blocks = elections.data.map((e) => {
    const counts = new Map<string, number>();
    for (const c of cands.data) if (c.election_id === e.id) counts.set(c.position_id, (counts.get(c.position_id) ?? 0) + 1);
    const items = [...counts.entries()].flatMap(([id, n]) => { const p = byId.get(id); return p ? [{ p, n }] : []; })
      .sort((a, b) => a.p.name.localeCompare(b.p.name));
    return { e, items };
  }).filter((b) => b.items.length > 0);

  return (
    <div className="container section stack">
      <p className="eyebrow">Positions</p>
      <h1>Election positions</h1>
      {!pos.configured ? <NotConnected what="Positions" /> : pos.error ? <Empty title={pos.error} /> :
        blocks.length === 0 ? <Empty title="No positions to show yet." hint="Positions appear under an election once it has approved candidates." /> : (
          blocks.map(({ e, items }) => (
            <section key={e.id} className="election-block stack" aria-label={e.name}>
              <ElectionHeading e={e} count={items.length} noun="position" />
              <div className="grid cols-3">
                {items.map(({ p, n }) => (
                  <article className="slip reveal" key={p.id}>
                    <span className="stamp">{p.winner_count > 1 ? `${p.winner_count} winners` : "1 winner"}</span>
                    <h3 style={{ marginTop: 12, fontSize: "1.3rem" }}>{p.name}</h3>
                    {p.description && <p className="muted">{p.description}</p>}
                    {p.requires_house && <p><span className="house-chip">Candidates represent a house</span></p>}
                    <p className="muted">{n} candidate{n === 1 ? "" : "s"}</p>
                    <Link className="btn btn-ghost" href={`/candidates?election=${e.id}&position=${p.id}`}>See candidates</Link>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
    </div>
  );
}
