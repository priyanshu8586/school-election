"use client";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Field, Loading, Msg, PageHead, Select, useFetch } from "./ui";
import type { PositionResult } from "@/lib/results/group";

type El = { id: string; name: string; status: string };
type Res = { election: El; positions: PositionResult[] };
const READY = ["voting_closed", "results_published", "archived"];

export default function ResultsManager() {
  const list = useFetch<{ items: El[] }>("/api/admin/elections");
  const [id, setId] = useState("");
  const elections = (list.data?.items ?? []).filter((e) => READY.includes(e.status));
  const current = id || elections[0]?.id || "";
  const res = useFetch<Res>(current ? `/api/admin/elections/${current}/results` : null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error ?? "Something went wrong." });
    setMsg({ kind: "ok", text: ok }); list.reload(); res.reload();
  }
  const finalize = () => {
    if (!window.confirm("Calculate results now? This replaces any earlier calculation and clears recorded tie decisions (they stay in the audit log).")) return;
    run(() => apiJson("POST", `/api/admin/elections/${current}/results/finalize`), "Results calculated.");
  };
  const move = (to: string, q: string, ok: string) => {
    if (!window.confirm(q)) return;
    run(() => apiJson("POST", `/api/admin/elections/${current}/transition`, { to }), ok);
  };
  const draw = (positionId: string) => {
    if (!window.confirm("Run a random draw among the tied candidates? The outcome is final and logged.")) return;
    run(() => apiJson("POST", `/api/admin/elections/${current}/results/ties`, { method: "draw", positionId }), "Draw recorded.");
  };
  const decide = (p: PositionResult) =>
    run(() => apiJson("POST", `/api/admin/elections/${current}/results/ties`, { method: "manual_decision", positionId: p.positionId, winners: picks[p.positionId] ?? [], note: notes[p.positionId] ?? "" }), "Decision recorded.");

  const el = res.data?.election ?? elections.find((e) => e.id === current);
  const positions = res.data?.positions ?? [];
  const open = positions.filter((p) => p.needsReview).length;
  const published = el?.status === "results_published";

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Results" intro="Calculate tallies after voting closes, settle any ties, then publish. Nothing is public until you publish." />
      {list.loading ? <Loading /> : elections.length === 0 ? <div className="notice"><strong>No closed elections yet.</strong> Results become available once voting has closed.</div> : (
        <>
          <Field label="Election">{(i) => <Select id={i} value={current} onChange={(e) => { setId(e.target.value); setMsg(null); }}>{elections.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.status.replace(/_/g, " ")})</option>)}</Select>}</Field>
          {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
          <div className="row-actions">
            {el?.status === "voting_closed" && <button className="btn btn-primary" disabled={busy} onClick={finalize}>{positions.length ? "Recalculate results" : "Calculate results"}</button>}
            {el?.status === "voting_closed" && positions.length > 0 && (
              <button className="btn btn-primary" disabled={busy || open > 0} onClick={() => move("results_published", "Publish results? Everyone will be able to see them.", "Results published.")}>Publish results</button>)}
            {published && <button className="btn btn-danger" disabled={busy} onClick={() => move("voting_closed", "Unpublish results? They disappear from the public site.", "Results unpublished.")}>Unpublish</button>}
            {positions.length > 0 && <>
              <a className="btn btn-ghost" href={`/api/admin/elections/${current}/results/report?format=csv`}>Download CSV</a>
              <a className="btn btn-ghost" href={`/api/admin/elections/${current}/results/report?format=pdf`}>Download PDF</a></>}
          </div>
          {open > 0 && <Msg kind="error">{open} position{open > 1 ? "s have" : " has"} an unresolved tie. Publishing is blocked until each is settled.</Msg>}

          {res.loading && !res.data ? <Loading /> : res.error ? <Msg kind="error">{res.error}</Msg> : positions.length === 0 ? <p className="muted">Results have not been calculated yet.</p> :
            positions.map((p) => (
              <section className="card" key={p.positionId} aria-label={p.name}>
                <h2 style={{ fontSize: "1.2rem" }}>{p.name} <span className="muted" style={{ fontSize: "0.9rem", fontWeight: 400 }}>· {p.winnerCount} winner{p.winnerCount > 1 ? "s" : ""} · {p.totalVotes} votes</span></h2>
                <div className="table-wrap"><table className="data">
                  <caption className="sr-only">Results for {p.name}</caption>
                  <thead><tr><th scope="col">Rank</th><th scope="col">Candidate</th><th scope="col">Class</th><th scope="col">House</th><th scope="col">Votes</th><th scope="col">Result</th></tr></thead>
                  <tbody>{p.candidates.map((c) => (
                    <tr key={c.id}><td>{c.rank}</td><th scope="row">{c.name}</th><td>{c.className}</td><td>{c.house ?? "—"}</td><td>{c.votes}</td>
                      <td>{c.winner ? <span className="badge">Winner</span> : c.tied ? <span className="badge" style={{ borderColor: "var(--danger)" }}>Tied</span> : ""}</td></tr>))}
                  </tbody></table></div>
                {p.needsReview && el?.status === "voting_closed" && (
                  <div style={{ marginTop: 12 }}>
                    <p><strong>Tie to settle.</strong> Rule for this position: {p.tieRule.replace(/_/g, " ")}.</p>
                    {p.tieRule === "seeded_draw" ? <button className="btn btn-primary" disabled={busy} onClick={() => draw(p.positionId)}>Run random draw</button> : (
                      <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px" }}>
                        <legend style={{ fontWeight: 700, padding: "0 6px" }}>Record the winner{p.winnerCount > 1 ? "s" : ""}</legend>
                        {p.candidates.filter((c) => c.tied).map((c) => (
                          <label key={c.id} style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44, fontWeight: 600 }}>
                            <input type="checkbox" style={{ width: 22, height: 22, minHeight: 0 }} checked={(picks[p.positionId] ?? []).includes(c.id)}
                              onChange={(e) => setPicks((s) => ({ ...s, [p.positionId]: e.target.checked ? [...(s[p.positionId] ?? []), c.id] : (s[p.positionId] ?? []).filter((x) => x !== c.id) }))} />{c.name}
                          </label>))}
                        <Field label="Reason (kept in the audit log)" hint="For example: the runoff held on the day, or the committee's decision.">
                          {(i) => <input id={i} value={notes[p.positionId] ?? ""} maxLength={500} onChange={(e) => setNotes((s) => ({ ...s, [p.positionId]: e.target.value }))} />}
                        </Field>
                        <button className="btn btn-primary" disabled={busy || !(picks[p.positionId]?.length) || (notes[p.positionId] ?? "").trim().length < 3} onClick={() => decide(p)}>Record decision</button>
                      </fieldset>)}
                  </div>)}
              </section>))}
        </>
      )}
    </div>
  );
}
