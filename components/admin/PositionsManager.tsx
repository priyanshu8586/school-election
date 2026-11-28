"use client";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Check, Field, Loading, Msg, PageHead, Select, TextArea, useFetch } from "./ui";
import ImageUpload from "./ImageUpload";

type Position = {
  id: string; name: string; description: string | null; icon_path: string | null; max_candidates: number | null;
  winner_count: number; max_votes_per_voter: number; requires_house: boolean; eligible_class_ids: string[]; tie_rule: string; is_active: boolean;
};
type ClassRow = { id: string; name: string };
const TIES: [string, string][] = [
  ["manual_review", "Manual review (no automatic winner)"], ["runoff", "Run-off election"],
  ["tie_all_win", "All tied candidates win (if seats allow)"], ["seeded_draw", "Random draw (logged)"],
];
const EMPTY = { name: "", description: "", icon_path: null as string | null, max_candidates: "" as string, winner_count: 1, max_votes_per_voter: 1, requires_house: false, eligible_class_ids: [] as string[], tie_rule: "manual_review", is_active: true };

export default function PositionsManager() {
  const { data, error, loading, reload } = useFetch<{ items: Position[] }>("/api/admin/positions");
  const classes = useFetch<{ items: ClassRow[] }>("/api/admin/classes");
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    const body = { ...form, description: form.description || null, max_candidates: form.max_candidates === "" ? null : Number(form.max_candidates) };
    const r = editing ? await apiJson("PATCH", `/api/admin/positions/${editing}`, body) : await apiJson("POST", "/api/admin/positions", body);
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: editing ? "Position updated." : "Position added." });
    setForm(EMPTY); setEditing(null); reload();
  }
  async function remove(p: Position) {
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return;
    const r = await apiJson("DELETE", `/api/admin/positions/${p.id}`);
    setMsg(r.ok ? { kind: "ok", text: "Position deleted." } : { kind: "error", text: r.error });
    if (r.ok) reload();
  }
  const toggleClass = (id: string) => setForm((f) => ({ ...f, eligible_class_ids: f.eligible_class_ids.includes(id) ? f.eligible_class_ids.filter((x) => x !== id) : [...f.eligible_class_ids, id] }));

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Positions" intro="Create any position you need. Turn on “Candidates belong to a house” for House Captain style positions." />
      <form className="slip" onSubmit={save}>
        <h2 style={{ fontSize: "1.2rem" }}>{editing ? "Edit position" : "Add a position"}</h2>
        <div className="form-grid">
          <Field label="Position name">{(id) => <input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={100} />}</Field>
          <Field label="Number of winners">{(id) => <input id={id} type="number" min={1} max={50} value={form.winner_count} onChange={(e) => setForm({ ...form, winner_count: Number(e.target.value) })} required />}</Field>
          <Field label="Votes per student" hint="Cannot exceed the number of winners.">{(id) => <input id={id} type="number" min={1} max={50} value={form.max_votes_per_voter} onChange={(e) => setForm({ ...form, max_votes_per_voter: Number(e.target.value) })} required />}</Field>
          <Field label="Maximum candidates" hint="Leave empty for no limit.">{(id) => <input id={id} type="number" min={1} max={200} value={form.max_candidates} onChange={(e) => setForm({ ...form, max_candidates: e.target.value })} />}</Field>
          <div className="wide"><Field label="Description">{(id) => <TextArea id={id} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={2000} />}</Field></div>
          <Field label="If there is a tie">{(id) => <Select id={id} value={form.tie_rule} onChange={(e) => setForm({ ...form, tie_rule: e.target.value })}>{TIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</Field>
          <Field label="Icon (optional)">{(id) => <ImageUpload id={id} kind="position-icon" value={form.icon_path} onChange={(p) => setForm({ ...form, icon_path: p })} />}</Field>
          <div className="wide">
            <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px", margin: "0 0 16px" }}>
              <legend style={{ fontWeight: 700, padding: "0 6px" }}>Eligible classes</legend>
              <p className="muted" style={{ margin: "0 0 4px" }}>Leave all unticked to allow every class.</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>
                {(classes.data?.items ?? []).map((c) => <Check key={c.id} label={c.name} checked={form.eligible_class_ids.includes(c.id)} onChange={() => toggleClass(c.id)} />)}
              </div>
            </fieldset>
          </div>
          <div className="wide">
            <Check label="Candidates belong to a house (shows a House dropdown when adding candidates)" checked={form.requires_house} onChange={(v) => setForm({ ...form, requires_house: v })} />
            <Check label="Enabled" checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} />
          </div>
        </div>
        <div className="row-actions" style={{ marginTop: 12 }}>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add position"}</button>
          {editing && <button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
        </div>
        {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
      </form>

      {loading ? <Loading /> : error ? <Msg kind="error">{error}</Msg> : !data?.items.length ? <div className="notice"><strong>No positions yet.</strong> Add your first position above.</div> : (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>Position</th><th>Winners</th><th>Rules</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{data.items.map((p) => (
            <tr key={p.id}>
              <td><strong>{p.name}</strong>{p.description && <div className="muted" style={{ fontSize: "0.85rem" }}>{p.description.slice(0, 80)}</div>}</td>
              <td>{p.winner_count}</td>
              <td>{p.requires_house && <span className="badge">House</span>} <span className="badge">{p.max_candidates ? `max ${p.max_candidates}` : "no limit"}</span> {p.eligible_class_ids.length > 0 && <span className="badge">{p.eligible_class_ids.length} classes</span>}</td>
              <td><span className={`badge ${p.is_active ? "ok" : ""}`}>{p.is_active ? "Enabled" : "Disabled"}</span></td>
              <td><div className="row-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(p.id); setForm({ name: p.name, description: p.description ?? "", icon_path: p.icon_path, max_candidates: p.max_candidates?.toString() ?? "", winner_count: p.winner_count, max_votes_per_voter: p.max_votes_per_voter, requires_house: p.requires_house, eligible_class_ids: p.eligible_class_ids, tie_rule: p.tie_rule, is_active: p.is_active }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                <button className="btn btn-danger btn-sm" onClick={() => remove(p)}>Delete</button>
              </div></td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  );
}
