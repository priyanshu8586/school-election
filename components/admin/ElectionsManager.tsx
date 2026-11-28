"use client";
import { useState } from "react";
import Link from "next/link";
import { apiJson } from "@/components/shared/postJson";
import { Check, Field, Loading, Msg, PageHead, TextArea, useFetch } from "./ui";

type Election = { id: string; name: string; start_at: string; end_at: string; status: string; election_position_links: { position_id: string }[] };
type Position = { id: string; name: string; is_active: boolean };
type ClassRow = { id: string; name: string };
const EMPTY = { name: "", description: "", start_at: "", end_at: "", rules_text: "", position_ids: [] as string[], eligible_class_ids: [] as string[] };
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function ElectionsManager() {
  const elections = useFetch<{ items: Election[] }>("/api/admin/elections");
  const positions = useFetch<{ items: Position[] }>("/api/admin/positions");
  const classes = useFetch<{ items: ClassRow[] }>("/api/admin/classes");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const toggle = (key: "position_ids" | "eligible_class_ids", id: string) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id] }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!form.start_at || !form.end_at) return setMsg({ kind: "error", text: "Choose a start and end date and time." });
    setBusy(true); setMsg(null);
    // datetime-local has no zone; the browser interprets it in the admin's local time zone.
    const r = await apiJson("POST", "/api/admin/elections", {
      ...form, description: form.description || null, rules_text: form.rules_text || null,
      start_at: new Date(form.start_at).toISOString(), end_at: new Date(form.end_at).toISOString(),
    });
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: "Draft election created." });
    setForm(EMPTY); elections.reload();
  }
  const activePositions = (positions.data?.items ?? []).filter((p) => p.is_active);
  const nameOf = new Map((positions.data?.items ?? []).map((p) => [p.id, p.name]));

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Elections" intro="Create a draft election, then open its page to edit it, preview the ballot and move it through its stages." />
      <form className="slip" onSubmit={save}>
        <h2 style={{ fontSize: "1.2rem" }}>Create an election</h2>
        <div className="form-grid">
          <div className="wide"><Field label="Election name">{(id) => <input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={3} maxLength={150} />}</Field></div>
          <div className="wide"><Field label="Description">{(id) => <TextArea id={id} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={5000} />}</Field></div>
          <Field label="Voting starts">{(id) => <input id={id} type="datetime-local" value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} required />}</Field>
          <Field label="Voting ends">{(id) => <input id={id} type="datetime-local" value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} required />}</Field>
          <div className="wide">
            <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px", margin: "0 0 16px" }}>
              <legend style={{ fontWeight: 700, padding: "0 6px" }}>Positions in this election</legend>
              {!activePositions.length && <p className="muted">Create positions first.</p>}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>{activePositions.map((p) => <Check key={p.id} label={p.name} checked={form.position_ids.includes(p.id)} onChange={() => toggle("position_ids", p.id)} />)}</div>
            </fieldset>
          </div>
          <div className="wide">
            <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px", margin: "0 0 16px" }}>
              <legend style={{ fontWeight: 700, padding: "0 6px" }}>Eligible classes</legend>
              <p className="muted" style={{ margin: "0 0 4px" }}>Leave all unticked to allow every class.</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>{(classes.data?.items ?? []).map((c) => <Check key={c.id} label={c.name} checked={form.eligible_class_ids.includes(c.id)} onChange={() => toggle("eligible_class_ids", c.id)} />)}</div>
            </fieldset>
          </div>
          <div className="wide"><Field label="Election rules (optional)">{(id) => <TextArea id={id} value={form.rules_text} onChange={(e) => setForm({ ...form, rules_text: e.target.value })} maxLength={10000} />}</Field></div>
        </div>
        <button className="btn btn-primary" disabled={busy || form.position_ids.length === 0}>{busy ? "Creating…" : "Create draft election"}</button>
        {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
      </form>

      {elections.loading ? <Loading /> : elections.error ? <Msg kind="error">{elections.error}</Msg> : !elections.data?.items.length ? <div className="notice"><strong>No elections yet.</strong></div> : (
        <div className="grid cols-2">{elections.data.items.map((e) => (
          <article className="card" key={e.id}>
            <span className="badge">{e.status.replace(/_/g, " ")}</span>
            <h3 style={{ marginTop: 8 }}><Link href={`/admin/elections/${e.id}`}>{e.name}</Link></h3>
            <p className="muted">{fmt(e.start_at)} to {fmt(e.end_at)}</p>
            <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{e.election_position_links.map((l) => <span className="badge" key={l.position_id}>{nameOf.get(l.position_id) ?? "Position"}</span>)}</p>
          </article>))}
        </div>
      )}
    </div>
  );
}
