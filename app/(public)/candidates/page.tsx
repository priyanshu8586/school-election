import type { Metadata } from "next";
import { getCandidates, getPositions } from "@/lib/database/public";
import { isUuid } from "@/lib/security/uuid";
import CandidateCard from "@/components/public/CandidateCard";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Candidates" };
export const revalidate = 60;

export default async function Candidates({ searchParams }: { searchParams: Promise<{ position?: string }> }) {
  const { position } = await searchParams;
  const filter = position && isUuid(position) ? position : undefined;
  const [cands, positions] = await Promise.all([getCandidates(filter), getPositions()]);
  const names = new Map(positions.data.map((p) => [p.id, p.name]));

  return (
    <div className="container section stack">
      <p className="eyebrow">Candidates</p>
      <h1>Meet the candidates</h1>
      {!cands.configured ? <NotConnected what="Candidates" /> : cands.error ? <Empty title={cands.error} /> :
        cands.data.length === 0 ? <Empty title="No approved candidates yet." hint="Candidates appear here after the school approves them." /> : (
          <div className="grid cols-3">
            {cands.data.map((c) => <CandidateCard key={c.candidate_id} c={c} positionName={names.get(c.position_id)} />)}
          </div>
        )}
    </div>
  );
}
