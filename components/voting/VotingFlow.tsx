"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { assetUrl } from "@/lib/assets";
import { canConfirm, toggleSelection } from "@/lib/voting/selection";
import type { BallotSheet, SheetCandidate, SheetPosition } from "@/lib/voting/ballot-sheet";

type View = { kind: "list" } | { kind: "pick" | "confirm" | "done"; positionId: string };
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

/** Fisher-Yates so list position never favours a candidate. */
function shuffled<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const shuffleSheet = (s: BallotSheet): BallotSheet => ({ ...s, positions: s.positions.map((p) => ({ ...p, candidates: shuffled(p.candidates) })) });
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

function Avatar({ c }: { c: SheetCandidate }) {
  const url = assetUrl(c.photo_path);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className="avatar" src={url} alt="" width={56} height={56} style={{ objectFit: "cover" }} /> : <div className="avatar" aria-hidden="true">{initials(c.full_name)}</div>;
}
function HouseChip({ c }: { c: SheetCandidate }) {
  return c.house_name ? <span className="house-chip"><span className="house-dot" style={{ background: c.house_color ?? "var(--primary)" }} aria-hidden="true" />{c.house_name}</span> : null;
}

export default function VotingFlow() {
  const [sheet, setSheet] = useState<BallotSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ kind: "list" });
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [electionId, setElectionId] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async (id: string | null) => {
    const r = await apiJson<BallotSheet>("GET", `/api/student/ballot-sheet${id ? `?election=${id}` : ""}`);
    if (r.ok) { setSheet(shuffleSheet(r.data)); setError(null); } else setError(r.error);
    setLoading(false);
  }, []);
  useEffect(() => { load(electionId); }, [load, electionId]);
  useEffect(() => { heading.current?.focus(); }, [view]);

  const position: SheetPosition | undefined = view.kind === "list" ? undefined : sheet?.positions.find((p) => p.id === view.positionId);

  async function confirm() {
    if (busy || !sheet?.election || !position) return;
    setBusy(true); setNotice(null);
    const r = await apiJson("POST", "/api/student/vote", { electionId: sheet.election.id, positionId: position.id, candidateIds: selected });
    setBusy(false);
    if (r.ok) {
      setSelected([]);                       // the choice is not kept anywhere after it is recorded
      setView({ kind: "done", positionId: position.id });
      load(electionId);
      return;
    }
    setNotice(r.error);
    if (r.status === 409 || r.status === 403) { setSelected([]); setView({ kind: "list" }); load(electionId); }
  }

  if (loading) return <p role="status" className="muted">Loading your ballot…</p>;
  if (error) return <p role="alert" className="notice" style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>{error}</p>;
  if (!sheet?.election) return <div className="notice"><strong>No election is open for voting right now.</strong><span className="muted">When your election opens it will appear here. Check the schedule for dates.</span></div>;
  if (!sheet.positions.length) return <div className="notice"><strong>You have no positions to vote for in {sheet.election.name}.</strong><span className="muted">If you think this is a mistake, ask your school office.</span></div>;

  const unvoted = sheet.positions.filter((p) => !p.voted);
  const allDone = unvoted.length === 0;
  const pct = Math.round((sheet.completed / sheet.total) * 100);

  return (
    <div className="stack">
      {sheet.elections.length > 1 && (
        <div className="field" style={{ maxWidth: 360 }}>
          <label htmlFor="el">Election</label>
          <select id="el" className="select" value={sheet.election.id} onChange={(e) => { setView({ kind: "list" }); setSelected([]); setElectionId(e.target.value); }}>
            {sheet.elections.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
      )}

      {notice && <p role="alert" className="notice" style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>{notice}</p>}

      {view.kind === "list" && (
        <>
          <div>
            <h1 ref={heading} tabIndex={-1}>{sheet.election.name}</h1>
            <p className="muted">Voting closes {fmt(sheet.election.end_at)}.</p>
          </div>
          <div className="slip" aria-live="polite">
            <p style={{ margin: 0, fontWeight: 700 }}>{allDone ? "You have voted for every position. Thank you!" : `${sheet.completed} of ${sheet.total} positions completed`}</p>
            <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Voting progress"><span style={{ width: `${pct}%` }} /></div>
          </div>
          <ul className="grid cols-2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {sheet.positions.map((p) => (
              <li key={p.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span className={`badge ${p.voted ? "ok" : ""}`} style={{ alignSelf: "flex-start" }}>{p.voted ? "Voted ✓" : "Not voted yet"}</span>
                <h2 style={{ fontSize: "1.25rem", margin: 0 }}>{p.name}</h2>
                {p.description && <p className="muted" style={{ margin: 0 }}>{p.description}</p>}
                <p className="muted" style={{ margin: 0 }}>{p.candidates.length} candidate{p.candidates.length === 1 ? "" : "s"}</p>
                {p.voted
                  ? <button className="btn btn-ghost" disabled>Vote recorded</button>
                  : <button className="btn btn-primary" onClick={() => { setNotice(null); setSelected([]); setView({ kind: "pick", positionId: p.id }); }}>Vote for {p.name}</button>}
              </li>
            ))}
          </ul>
        </>
      )}

      {view.kind === "pick" && position && (
        <>
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => { setSelected([]); setView({ kind: "list" }); }}>← Back to positions</button>
          <div>
            <h1 ref={heading} tabIndex={-1}>{position.name}</h1>
            <p className="muted">{position.max_votes_per_voter > 1 ? `Choose up to ${position.max_votes_per_voter} candidates.` : "Choose one candidate."} Read each profile before you decide. Candidates are shown in random order.</p>
          </div>
          {position.candidates.length === 0 ? <div className="notice"><strong>No approved candidates for this position.</strong></div> : (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="sr-only">Candidates for {position.name}</legend>
              <div className="grid cols-2">
                {position.candidates.map((c) => {
                  const on = selected.includes(c.candidate_id);
                  return (
                    <div key={c.candidate_id} className={`slip choice ${on ? "selected" : ""}`}>
                      <label style={{ display: "block", cursor: "pointer" }}>
                        <input className="sr-only" type={position.max_votes_per_voter > 1 ? "checkbox" : "radio"} name="candidate" checked={on}
                          onChange={() => setSelected(toggleSelection(selected, c.candidate_id, position.max_votes_per_voter))} />
                        <span className="candidate-head"><Avatar c={c} /><span>
                          <strong style={{ fontFamily: "var(--font-display)", fontSize: "1.15rem" }}>{c.full_name}</strong><br />
                          <span className="muted">Class {c.class_name}{c.section_name ? ` · ${c.section_name}` : ""}</span>
                        </span></span>
                        <span style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
                          <HouseChip c={c} />
                          {c.symbol_label && <span className="house-chip">Symbol: {c.symbol_label}</span>}
                        </span>
                        {c.introduction && <span className="muted" style={{ display: "block" }}>{c.introduction.length > 160 ? `${c.introduction.slice(0, 160)}…` : c.introduction}</span>}
                        <span className="pick-mark" aria-hidden="true">{on ? "✓ Selected" : "Tap to select"}</span>
                      </label>
                      <a href={`/candidates/${c.candidate_id}`} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: 8 }}>View full profile (opens in a new tab)</a>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          )}
          <div className="sticky-bar">
            <button className="btn btn-primary" disabled={!canConfirm(selected, position.max_votes_per_voter)} onClick={() => setView({ kind: "confirm", positionId: position.id })}>Continue to confirm</button>
          </div>
        </>
      )}

      {view.kind === "confirm" && position && (
        <>
          <h1 ref={heading} tabIndex={-1}>Confirm your vote</h1>
          <div className="slip">
            <span className="stamp">{position.name}</span>
            <ul style={{ listStyle: "none", padding: 0, margin: "12px 0" }}>
              {position.candidates.filter((c) => selected.includes(c.candidate_id)).map((c) => (
                <li key={c.candidate_id} className="candidate-head"><Avatar c={c} /><span><strong>{c.full_name}</strong><br /><span className="muted">Class {c.class_name}</span> <HouseChip c={c} /></span></li>
              ))}
            </ul>
            <p><strong>Your vote is final.</strong> You cannot change it or vote again for this position. Your name is not attached to your choice.</p>
            <div className="row-actions">
              <button className="btn btn-primary" onClick={confirm} disabled={busy}>{busy ? "Recording your vote…" : "Confirm my vote"}</button>
              <button className="btn btn-ghost" onClick={() => setView({ kind: "pick", positionId: position.id })} disabled={busy}>Go back</button>
            </div>
          </div>
        </>
      )}

      {view.kind === "done" && (
        <>
          <div className="slip" role="status">
            <span className="stamp">Recorded</span>
            <h1 ref={heading} tabIndex={-1} style={{ marginTop: 12 }}>Your vote has been recorded</h1>
            <p className="muted">{sheet.positions.find((p) => p.id === view.positionId)?.name}: thank you for voting. For privacy, your choice is not shown again.</p>
            <div className="row-actions">
              {!allDone && <button className="btn btn-primary" onClick={() => { setNotice(null); setView({ kind: "pick", positionId: unvoted[0].id }); }}>Vote for {unvoted[0].name}</button>}
              <button className="btn btn-ghost" onClick={() => setView({ kind: "list" })}>{allDone ? "See my progress" : "Back to positions"}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
