"use client";
import Link from "next/link";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Check, Field, Loading, Msg, PageHead, TextArea, useFetch } from "./ui";

type Election = {
  id: string; name: string; description: string | null; start_at: string; end_at: string; status: string; rules_text: string | null;
  eligible_class_ids: string[]; election_position_links: { position_id: string }[];
};
type Position = { id: string; name: string; is_active: boolean };
type ClassRow = { id: string; name: string };
type Candidate = {
  id: string; election_id: string; position_id: string; status: string;
  students: { full_name: string; classes: { name: string } | null; sections: { name: string } | null } | null;
  houses: { name: string } | null;
};

// Mirrors the database guard. The database is the authority; this only decides which buttons to show.
const NEXT: Record<string, { to: string; label: string; tone?: "danger" }[]> = {
  draft: [{ to: "upcoming", label: "Publish as upcoming" }],
  upcoming: [{ to: "registration_open", label: "Open candidate registration" }, { to: "voting_open", label: "Open voting now" }, { to: "draft", label: "Back to draft" }],
  registration_open: [{ to: "voting_open", label: "Open voting now" }, { to: "upcoming", label: "Back to upcoming" }],
  voting_open: [{ to: "voting_closed", label: "Close voting", tone: "danger" }],
  voting_closed: [{ to: "archived", label: "Archive" }],
  results_published: [{ to: "archived", label: "Archive" }],
  archived: [],
};
const LOCKED = ["voting_open", "voting_closed", "results_published", "archived"];
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function ElectionDetail({ id }: { id: string }) {
  const el = useFetch<{ item: Election }>(`/api/admin/elections/${id}`);
  const positions = useFetch<{ items: Position[] }>("/api/admin/positions");
  const classes = useFetch<{ items: ClassRow[] }>("/api/admin/classes");
  const cands = useFetch<{ items: Candidate[] }>(`/api/admin/candidates?election_id=${id}`);
  const dash = useFetch<{ participation: { eligible: number; voted: number; rate: number } }>(`/api/admin/dashboard?election=${id}`);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ name: string; description: string; start_at: string; end_at: string; rules_text: string; position_ids: string[]; eligible_class_ids: string[] } | null>(null);

  if (el.loading && !el.data) return <div className="container section"><Loading /></div>;
  if (el.error || !el.data) return <div className="container section"><Msg kind="error">{el.error ?? "Election not found."}</Msg></div>;
  const e = el.data.item;
  const locked = LOCKED.includes(e.status);
  const expired = e.status === "voting_open" && new Date(e.end_at) <= new Date();
  const posIds = e.election_position_links.map((l) => l.position_id);
  const posName = new Map((positions.data?.items ?? []).map((p) => [p.id, p.name]));
  const approved = (cands.data?.items ?? []).filter((c) => c.status === "approved");

  async function move(to: string, label: string) {
    if (busy) return;
    if (!window.confirm(`${label}? ${to === "voting_open" ? "Eligible students will be able to vote immediately." : to === "voting_closed" ? "No more votes can be cast." : ""}`)) return;
    setBusy(true); setMsg(null);
    const r = await apiJson("POST", `/api/admin/elections/${id}/transition`, { to });
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: "Status updated." });
    el.reload(); dash.reload();
  }
  function startEdit() {
    setForm({ name: e.name, description: e.description ?? "", start_at: local(e.start_at), end_at: local(e.end_at), rules_text: e.rules_text ?? "", position_ids: posIds, eligible_class_ids: e.eligible_class_ids });
  }
  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    if (!form || busy) return;
    setBusy(true); setMsg(null);
    const r = await apiJson("PATCH", `/api/admin/elections/${id}`, {
      name: form.name, description: form.description || null, rules_text: form.rules_text || null,
      start_at: new Date(form.start_at).toISOString(), end_at: new Date(form.end_at).toISOString(),
      eligible_class_ids: form.eligible_class_ids, position_ids: form.position_ids,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: "Election updated." }); setForm(null); el.reload();
  }
  const toggle = (k: "position_ids" | "eligible_class_ids", v: string) =>
    setForm((f) => f && ({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }));
  async function remove() {
    if (!window.confirm("Delete this election? Only drafts and upcoming elections can be deleted.")) return;
    const r = await apiJson("DELETE", `/api/admin/elections/${id}`);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    window.location.assign("/admin/elections");
  }
  const part = dash.data?.participation;

  return (
    <div className="container section stack">
      <p><Link href="/admin/elections">← All elections</Link></p>
      <PageHead eyebrow="Election" title={e.name} />
      <p><span className="badge">{e.status.replace(/_/g, " ")}</span> <span className="muted">{fmt(e.start_at)} to {fmt(e.end_at)}</span></p>
      {e.description && <p>{e.description}</p>}
      {expired && <Msg kind="error">The scheduled end time has passed but voting is still open. Close voting now, or the scheduled job will close it.</Msg>}
      {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}

      <section className="card" aria-labelledby="stage">
        <h2 id="stage" style={{ fontSize: "1.2rem" }}>Stage</h2>
        <div className="row-actions">
          {(NEXT[e.status] ?? []).map((n) => (
            <button key={n.to} type="button" className={`btn ${n.tone === "danger" ? "btn-danger" : "btn-primary"}`} disabled={busy} onClick={() => move(n.to, n.label)}>{n.label}</button>
          ))}
          {!NEXT[e.status]?.length && <span className="muted">No further stages.</span>}
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>Opening voting needs the scheduled window to be current and an approved candidate in every active position. Publishing results is a separate step by a results manager.</p>
      </section>

      {part && e.status !== "draft" && e.status !== "upcoming" && (
        <section className="card" aria-labelledby="turn">
          <h2 id="turn" style={{ fontSize: "1.2rem" }}>Turnout</h2>
          <p style={{ margin: 0 }}><strong>{part.rate}%</strong> · {part.voted} of {part.eligible} eligible students have voted. Counts only; choices are never shown here.</p>
        </section>
      )}

      <section className="card" aria-labelledby="prev">
        <h2 id="prev" style={{ fontSize: "1.2rem" }}>Ballot preview</h2>
        <p className="muted">Positions and approved candidates, as students will see them.</p>
        {cands.loading ? <Loading /> : posIds.map((pid) => {
          const list = approved.filter((c) => c.position_id === pid);
          return (
            <div key={pid} style={{ marginBottom: 12 }}>
              <h3 style={{ fontSize: "1.05rem", margin: "0 0 4px" }}>{posName.get(pid) ?? "Position"}</h3>
              {list.length === 0 ? <p className="muted" style={{ margin: 0 }}>No approved candidates yet.</p> :
                <ul style={{ margin: 0 }}>{list.map((c) => <li key={c.id}>{c.students?.full_name}{c.students?.classes ? ` · ${c.students.classes.name}${c.students.sections ? ` ${c.students.sections.name}` : ""}` : ""}{c.houses ? ` · ${c.houses.name}` : ""}</li>)}</ul>}
            </div>
          );
        })}
      </section>

      <section className="card" aria-labelledby="edit">
        <h2 id="edit" style={{ fontSize: "1.2rem" }}>Details</h2>
        {locked ? <p className="muted">Details are locked because voting has started.</p> : !form ? (
          <div className="row-actions"><button type="button" className="btn btn-ghost" onClick={startEdit}>Edit details</button><button type="button" className="btn btn-danger" onClick={remove}>Delete election</button></div>
        ) : (
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="wide"><Field label="Election name">{(i) => <input id={i} value={form.name} onChange={(x) => setForm({ ...form, name: x.target.value })} required minLength={3} maxLength={150} />}</Field></div>
              <div className="wide"><Field label="Description">{(i) => <TextArea id={i} value={form.description} onChange={(x) => setForm({ ...form, description: x.target.value })} maxLength={5000} />}</Field></div>
              <Field label="Voting starts">{(i) => <input id={i} type="datetime-local" value={form.start_at} onChange={(x) => setForm({ ...form, start_at: x.target.value })} required />}</Field>
              <Field label="Voting ends">{(i) => <input id={i} type="datetime-local" value={form.end_at} onChange={(x) => setForm({ ...form, end_at: x.target.value })} required />}</Field>
              <div className="wide"><fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px", margin: "0 0 16px" }}>
                <legend style={{ fontWeight: 700, padding: "0 6px" }}>Positions</legend>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>{(positions.data?.items ?? []).filter((p) => p.is_active || form.position_ids.includes(p.id)).map((p) => <Check key={p.id} label={p.name} checked={form.position_ids.includes(p.id)} onChange={() => toggle("position_ids", p.id)} />)}</div>
              </fieldset></div>
              <div className="wide"><fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px", margin: "0 0 16px" }}>
                <legend style={{ fontWeight: 700, padding: "0 6px" }}>Eligible classes</legend>
                <p className="muted" style={{ margin: "0 0 4px" }}>Leave all unticked to allow every class.</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>{(classes.data?.items ?? []).map((c) => <Check key={c.id} label={c.name} checked={form.eligible_class_ids.includes(c.id)} onChange={() => toggle("eligible_class_ids", c.id)} />)}</div>
              </fieldset></div>
              <div className="wide"><Field label="Election rules">{(i) => <TextArea id={i} value={form.rules_text} onChange={(x) => setForm({ ...form, rules_text: x.target.value })} maxLength={10000} />}</Field></div>
            </div>
            <div className="row-actions"><button className="btn btn-primary" disabled={busy || form.position_ids.length === 0}>{busy ? "Saving…" : "Save changes"}</button><button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
