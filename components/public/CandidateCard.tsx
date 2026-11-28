import Link from "next/link";
import type { PublicCandidate } from "@/lib/database/public";
import { assetUrl } from "@/lib/assets";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

export default function CandidateCard({ c, positionName }: { c: PublicCandidate; positionName?: string }) {
  return (
    <article className="slip reveal">
      <div className="candidate-head">
        {assetUrl(c.photo_path)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img className="avatar" src={assetUrl(c.photo_path)!} alt={`Photograph of ${c.full_name}`} width={56} height={56} loading="lazy" style={{ objectFit: "cover" }} />
          : <div className="avatar" aria-hidden="true">{initials(c.full_name)}</div>}
        <div>
          <h3 style={{ margin: 0 }}>{c.full_name}</h3>
          <span className="muted">Class {c.class_name}{c.section_name ? ` · Section ${c.section_name}` : ""}</span>
        </div>
      </div>
      <p style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {positionName && <span className="stamp">{positionName}</span>}
        {c.house_name && (
          <span className="house-chip">
            <span className="house-dot" style={{ background: c.house_color ?? "var(--primary)" }} aria-hidden="true" />
            {c.house_name}
          </span>
        )}
        {c.symbol_label && <span className="house-chip">Symbol: {c.symbol_label}</span>}
      </p>
      {c.introduction && <p className="muted">{c.introduction.length > 140 ? `${c.introduction.slice(0, 140)}…` : c.introduction}</p>}
      <Link className="btn btn-ghost" href={`/candidates/${c.candidate_id}`}>View profile</Link>
    </article>
  );
}
