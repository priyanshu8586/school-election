"use client";
import { Fragment, useMemo, useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Field, Loading, Msg, PageHead, Select, TextArea, useFetch } from "./ui";
import ImageUpload from "./ImageUpload";

type Election = { id: string; name: string; status: string; election_position_links: { position_id: string }[] };
type Position = { id: string; name: string; requires_house: boolean; is_active: boolean };
type House = { id: string; name: string; is_active: boolean };
type Candidate = {
  id: string; election_id: string; position_id: string; house_id: string | null; photo_path: string | null;
  symbol_label: string | null; introduction: string | null; achievements: string | null; manifesto: string | null; status: string;
  students: { student_code: string; full_name: string; classes: { name: string } | null; sections: { name: string } | null } | null;
  houses: { name: string } | null; election_positions: { name: string } | null;
};
type Form = {
  election_id: string; position_id: string; student_code: string; house_id: string; symbol_label: string;
  introduction: string; achievements: string; manifesto: string; photo_path: string | null;
};
const EMPTY: Form = { election_id: "", position_id: "", student_code: "", house_id: "", symbol_label: "", introduction: "", achievements: "", manifesto: "", photo_path: null };
const LOCKED = ["voting_open", "voting_closed", "results_published", "archived"];

export default function CandidatesManager() {
  const elections = useFetch<{ items: Election[] }>("/api/admin/elections");
  const positions = useFetch<{ items: Position[] }>("/api/admin/positions");
  const houses = useFetch<{ items: House[] }>("/api/admin/houses");
  const [filter, setFilter] = useState("");
  const cands = useFetch<{ items: Candidate[] }>(`/api/admin/candidates${filter ? `?election_id=${filter}` : ""}`);

  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const election = elections.data?.items.find((e) => e.id === form.election_id);
  const electionPositions = useMemo(() => {
    const linked = new Set(election?.election_position_links.map((l) => l.position_id));
    return (positions.data?.items ?? []).filter((p) => linked.has(p.id) && p.is_active);
  }, [election, positions.data]);
  const position = positions.data?.items.find((p) => p.id === form.position_id);
  // The House field is driven by the position's `requires_house` setting in the database, never by its name.
  const needsHouse = !!position?.requires_house;
  const locked = election ? LOCKED.includes(election.status) : false;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (needsHouse && !form.house_id) return setMsg({ kind: "error", text: "House Name is required for this position." });
    setBusy(true); setMsg(null);
    const common = {
      house_id: needsHouse ? form.house_id : form.house_id || null, photo_path: form.photo_path,
      symbol_label: form.symbol_label || null, introduction: form.introduction || null,
      achievements: form.achievements || null, manifesto: form.manifesto || null,
    };
    const r = editing
      ? await apiJson("PATCH", `/api/admin/candidates/${editing}`, common)
      : await apiJson("POST", "/api/admin/candidates", { election_id: form.election_id, position_id: form.position_id, student_code: form.student_code, ...common });
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: editing ? "Candidate updated." : "Candidate added. Approve them below to show them to students." });
    setForm({ ...EMPTY, election_id: form.election_id }); setEditing(null); cands.reload();
  }
  async function setStatus(c: Candidate, status: "approved" | "rejected") {
    const r = await apiJson("PATCH", `/api/admin/candidates/${c.id}`, { status });
    setMsg(r.ok ? { kind: "ok", text: `Candidate ${status}.` } : { kind: "error", text: r.error });
    if (r.ok) cands.reload();
  }
  async function remove(c: Candidate) {
    if (!window.confirm(`Delete ${c.students?.full_name ?? "this candidate"}? This cannot be undone.`)) return;
    const r = await apiJson("DELETE", `/api/admin/candidates/${c.id}`);
    setMsg(r.ok ? { kind: "ok", text: "Candidate deleted." } : { kind: "error", text: r.error });
    if (r.ok) cands.reload();
  }
  function edit(c: Candidate) {
    setEditing(c.id);
    setForm({ election_id: c.election_id, position_id: c.position_id, student_code: c.students?.student_code ?? "", house_id: c.house_id ?? "",
      symbol_label: c.symbol_label ?? "", introduction: c.introduction ?? "", achievements: c.achievements ?? "", manifesto: c.manifesto ?? "", photo_path: c.photo_path });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const loading = elections.loading || positions.loading || houses.loading;
  const loadErr = elections.error || positions.error || houses.error;

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Candidates" intro="Add candidates to an election position, then approve them. Only approved candidates are shown to students." />
      {loading ? <Loading /> : loadErr ? <Msg kind="error">{loadErr}</Msg> : !elections.data?.items.length ? (
        <div className="notice"><strong>Create an election first.</strong> Candidates belong to an election and one of its positions.</div>
      ) : (
        <form className="slip" onSubmit={save}>
          <h2 style={{ fontSize: "1.2rem" }}>{editing ? "Edit candidate" : "Add a candidate"}</h2>
          {locked && <Msg kind="error">Voting has started for this election, so candidates can no longer be changed.</Msg>}
          <div className="form-grid">
            <Field label="Election">{(id) => (
              <Select id={id} value={form.election_id} disabled={!!editing} required onChange={(e) => setForm({ ...form, election_id: e.target.value, position_id: "", house_id: "" })}>
                <option value="">Choose an election</option>
                {elections.data!.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>)}</Field>
            <Field label="Election position">{(id) => (
              <Select id={id} value={form.position_id} disabled={!!editing || !form.election_id} required onChange={(e) => setForm({ ...form, position_id: e.target.value, house_id: "" })}>
                <option value="">Choose a position</option>
                {electionPositions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>)}</Field>
            <Field label="Student ID" hint="The candidate must already be on the student roster.">{(id) => (
              <input id={id} value={form.student_code} disabled={!!editing} required onChange={(e) => setForm({ ...form, student_code: e.target.value })} autoComplete="off" />)}</Field>
            {needsHouse && (
              <Field label="House Name" hint="Required for this position. Houses come from House Management.">{(id) => (
                <Select id={id} value={form.house_id} required onChange={(e) => setForm({ ...form, house_id: e.target.value })}>
                  <option value="">Enter your House Name here</option>
                  {(houses.data?.items ?? []).filter((h) => h.is_active || h.id === form.house_id).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </Select>)}</Field>
            )}
            <Field label="Candidate symbol (name)">{(id) => <input id={id} value={form.symbol_label} maxLength={60} onChange={(e) => setForm({ ...form, symbol_label: e.target.value })} />}</Field>
            <div className="wide"><Field label="Candidate photograph">{(id) => <ImageUpload id={id} kind="candidate-photo" value={form.photo_path} onChange={(p) => setForm({ ...form, photo_path: p })} />}</Field></div>
            <div className="wide"><Field label="Introduction">{(id) => <TextArea id={id} rows={3} maxLength={1000} value={form.introduction} onChange={(e) => setForm({ ...form, introduction: e.target.value })} />}</Field></div>
            <div className="wide"><Field label="Achievements">{(id) => <TextArea id={id} rows={3} maxLength={3000} value={form.achievements} onChange={(e) => setForm({ ...form, achievements: e.target.value })} />}</Field></div>
            <div className="wide"><Field label="Manifesto">{(id) => <TextArea id={id} rows={5} maxLength={8000} value={form.manifesto} onChange={(e) => setForm({ ...form, manifesto: e.target.value })} />}</Field></div>
          </div>
          <div className="row-actions" style={{ marginTop: 12 }}>
            <button className="btn btn-primary" disabled={busy || locked}>{busy ? "Saving…" : editing ? "Save changes" : "Add candidate"}</button>
            {editing && <button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
          </div>
          {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
        </form>
      )}

      <div className="field" style={{ maxWidth: 360 }}>
        <label htmlFor="cfilter">Show candidates for</label>
        <Select id="cfilter" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All elections</option>
          {(elections.data?.items ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
      </div>

      {cands.loading ? <Loading /> : cands.error ? <Msg kind="error">{cands.error}</Msg> : !cands.data?.items.length ? <div className="notice"><strong>No candidates yet.</strong></div> : (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>Candidate</th><th>Position</th><th>House</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{cands.data.items.map((c) => (
            <Fragment key={c.id}>
              <tr>
                <td><strong>{c.students?.full_name}</strong><br /><span className="muted">{c.students?.student_code} · Class {c.students?.classes?.name}{c.students?.sections ? ` ${c.students.sections.name}` : ""}</span></td>
                <td>{c.election_positions?.name}</td>
                <td>{c.houses?.name ?? "—"}</td>
                <td><span className={`badge ${c.status === "approved" ? "ok" : ""}`}>{c.status}</span></td>
                <td><div className="row-actions">
                  <button className="btn btn-ghost btn-sm" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>Preview</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => edit(c)}>Edit</button>
                  {c.status !== "approved" && <button className="btn btn-primary btn-sm" onClick={() => setStatus(c, "approved")}>Approve</button>}
                  {c.status !== "rejected" && <button className="btn btn-ghost btn-sm" onClick={() => setStatus(c, "rejected")}>Reject</button>}
                  <button className="btn btn-danger btn-sm" onClick={() => remove(c)}>Delete</button>
                </div></td>
              </tr>
              {open === c.id && (
                <tr><td colSpan={5}>
                  <div className="stack" style={{ whiteSpace: "pre-line" }}>
                    {c.symbol_label && <p><strong>Symbol:</strong> {c.symbol_label}</p>}
                    {c.introduction && <p><strong>Introduction</strong><br />{c.introduction}</p>}
                    {c.achievements && <p><strong>Achievements</strong><br />{c.achievements}</p>}
                    {c.manifesto && <p><strong>Manifesto</strong><br />{c.manifesto}</p>}
                    {!c.introduction && !c.achievements && !c.manifesto && <p className="muted">No profile text yet.</p>}
                  </div>
                </td></tr>
              )}
            </Fragment>))}
          </tbody></table></div>
      )}
    </div>
  );
}
