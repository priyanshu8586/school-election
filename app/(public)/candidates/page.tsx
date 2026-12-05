import type { Metadata } from "next";
import { getCandidates, getElections, getPositions, type PublicCandidate } from "@/lib/database/public";
import { isUuid } from "@/lib/security/uuid";
import CandidateCard from "@/components/public/CandidateCard";
import ElectionHeading from "@/components/public/ElectionHeading";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Candidates" };
export const revalidate = 60;

export default async function Candidates({ searchParams }: { searchParams: Promise<{ position?: string; election?: string }> }) {
  const { position, election } = await searchParams;
  const posFilter = position && isUuid(position) ? position : undefined;
  const elFilter = election && isUuid(election) ? election : undefined;
  const [cands, positions, elections] = await Promise.all([getCandidates(posFilter), getPositions(), getElections()]);
  const names = new Map(positions.data.map((p) => [p.id, p.name]));

  // One block per election, and inside it one group per position.
  const blocks = elections.data
    .filter((e) => !elFilter || e.id === elFilter)
    .map((e) => {
      const items = cands.data.filter((c) => c.election_id === e.id);
      const byPos = new Map<string, PublicCandidate[]>();
      for (const c of items) byPos.set(c.position_id, [...(byPos.get(c.position_id) ?? []), c]);
      const groups = [...byPos.entries()].sort((a, b) => (names.get(a[0]) ?? "").localeCompare(names.get(b[0]) ?? ""));
      return { e, count: items.length, groups };
    })
    .filter((b) => b.count > 0);

  return (
    <div className="container section stack">
      <p className="eyebrow">Candidates</p>
      <h1>Meet the candidates</h1>
      {!cands.configured ? <NotConnected what="Candidates" /> : cands.error ? <Empty title={cands.error} /> :
        blocks.length === 0 ? <Empty title="No approved candidates yet." hint="Candidates appear here after the school approves them." /> : (
          blocks.map(({ e, count, groups }) => (
            <section key={e.id} className="election-block stack" aria-label={e.name}>
              <ElectionHeading e={e} count={count} noun="candidate" />
              {groups.map(([pid, list]) => (
                <div key={pid} className="stack">
                  <h3 className="position-title">{names.get(pid) ?? "Position"}</h3>
                  <div className="grid cols-3">{list.map((c) => <CandidateCard key={c.candidate_id} c={c} />)}</div>
                </div>
              ))}
            </section>
          ))
        )}
    </div>
  );
}
