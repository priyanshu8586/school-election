import type { Metadata } from "next";
import Link from "next/link";
import { getPositions } from "@/lib/database/public";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Positions" };
export const revalidate = 60;

export default async function Positions() {
  const r = await getPositions();
  return (
    <div className="container section stack">
      <p className="eyebrow">Positions</p>
      <h1>Election positions</h1>
      {!r.configured ? <NotConnected what="Positions" /> : r.error ? <Empty title={r.error} /> :
        r.data.length === 0 ? <Empty title="No positions have been created yet." /> : (
          <div className="grid cols-3">
            {r.data.map((p) => (
              <article className="slip" key={p.id}>
                <span className="stamp">{p.winner_count > 1 ? `${p.winner_count} winners` : "1 winner"}</span>
                <h2 style={{ marginTop: 12, fontSize: "1.3rem" }}>{p.name}</h2>
                {p.description && <p className="muted">{p.description}</p>}
                {p.requires_house && <p><span className="house-chip">Candidates represent a house</span></p>}
                <Link className="btn btn-ghost" href={`/candidates?position=${p.id}`}>See candidates</Link>
              </article>
            ))}
          </div>
        )}
    </div>
  );
}
