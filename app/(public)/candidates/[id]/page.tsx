import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCandidate, getPositions } from "@/lib/database/public";
import { isUuid } from "@/lib/security/uuid";
import { assetUrl } from "@/lib/assets";
import NotConnected from "@/components/public/NotConnected";

export const metadata: Metadata = { title: "Candidate profile" };
export const revalidate = 60;

export default async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const r = await getCandidate(id);
  if (!r.configured) return <div className="container section"><NotConnected what="Candidate profiles" /></div>;
  if (!r.data) notFound();
  const c = r.data;
  const positions = await getPositions();
  const positionName = positions.data.find((p) => p.id === c.position_id)?.name;

  return (
    <div className="container section stack">
      <Link href="/candidates">← All candidates</Link>
      <article className="slip">
        <div className="candidate-head">
          {assetUrl(c.photo_path)
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="avatar" src={assetUrl(c.photo_path)!} alt={`Photograph of ${c.full_name}`} width={56} height={56} style={{ objectFit: "cover" }} />
            : <div className="avatar" aria-hidden="true">{c.full_name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")}</div>}
          <div>
            <h1 style={{ margin: 0, fontSize: "clamp(1.6rem,5vw,2.4rem)" }}>{c.full_name}</h1>
            <p className="muted" style={{ margin: 0 }}>Class {c.class_name}{c.section_name ? ` · Section ${c.section_name}` : ""}</p>
          </div>
        </div>
        <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {positionName && <span className="stamp">{positionName}</span>}
          {c.house_name && <span className="house-chip"><span className="house-dot" style={{ background: c.house_color ?? "var(--primary)" }} aria-hidden="true" />{c.house_name}</span>}
          {c.symbol_label && <span className="house-chip">Symbol: {c.symbol_label}</span>}
        </p>
        {c.introduction && <><h2>Introduction</h2><p style={{ whiteSpace: "pre-line" }}>{c.introduction}</p></>}
        {c.achievements && <><h2>Achievements</h2><p style={{ whiteSpace: "pre-line" }}>{c.achievements}</p></>}
        {c.manifesto && <><h2>Manifesto</h2><p style={{ whiteSpace: "pre-line" }}>{c.manifesto}</p></>}
      </article>
    </div>
  );
}
