"use client";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { assetUrl } from "@/lib/assets";
import { Check, Field, Loading, Msg, PageHead, useFetch } from "./ui";
import ImageUpload from "./ImageUpload";

type House = { id: string; name: string; color_hex: string; logo_path: string | null; is_active: boolean };
const logoOf = (h: House) => assetUrl(h.logo_path);
const EMPTY = { name: "", color_hex: "#243B80", logo_path: null as string | null, is_active: true };

export default function HousesManager() {
  const { data, error, loading, reload } = useFetch<{ items: House[] }>("/api/admin/houses");
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    const r = editing ? await apiJson("PATCH", `/api/admin/houses/${editing}`, form) : await apiJson("POST", "/api/admin/houses", form);
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: editing ? "House updated." : "House added." });
    setForm(EMPTY); setEditing(null); reload();
  }
  async function remove(h: House) {
    if (!window.confirm(`Delete ${h.name}? This cannot be undone.`)) return;
    const r = await apiJson("DELETE", `/api/admin/houses/${h.id}`);
    setMsg(r.ok ? { kind: "ok", text: "House deleted." } : { kind: "error", text: r.error });
    if (r.ok) reload();
  }
  async function toggle(h: House) {
    const r = await apiJson("PATCH", `/api/admin/houses/${h.id}`, { is_active: !h.is_active });
    if (!r.ok) setMsg({ kind: "error", text: r.error }); else reload();
  }

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Houses" intro="Houses appear as a dropdown on candidates for positions that need one. Names are not hard-coded anywhere." />
      <form className="slip" onSubmit={save}>
        <h2 style={{ fontSize: "1.2rem" }}>{editing ? "Edit house" : "Add a house"}</h2>
        <div className="form-grid">
          <Field label="House name">{(id) => <input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={60} />}</Field>
          <Field label="House colour">{(id) => <input id={id} type="color" value={form.color_hex} onChange={(e) => setForm({ ...form, color_hex: e.target.value.toUpperCase() })} style={{ padding: 4 }} />}</Field>
          <div className="wide"><Field label="House logo (optional)">{(id) => <ImageUpload id={id} kind="house-logo" value={form.logo_path} onChange={(p) => setForm({ ...form, logo_path: p })} />}</Field></div>
          <div className="wide"><Check label="Active" checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} /></div>
        </div>
        <div className="row-actions" style={{ marginTop: 12 }}>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add house"}</button>
          {editing && <button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
        </div>
        {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
      </form>

      {loading ? <Loading /> : error ? <Msg kind="error">{error}</Msg> : !data?.items.length ? <div className="notice"><strong>No houses yet.</strong> Add your first house above.</div> : (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>House</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{data.items.map((h) => (
            <tr key={h.id}>
              <td style={{ display: "flex", gap: 10, alignItems: "center" }}>
                {logoOf(h) ? <img className="thumb" src={logoOf(h)!} alt="" /> : null}
                <strong>{h.name}</strong> <span className="swatch" style={{ background: h.color_hex }} title={h.color_hex} aria-label={`Colour ${h.color_hex}`} />
              </td>
              <td><span className={`badge ${h.is_active ? "ok" : ""}`}>{h.is_active ? "Active" : "Inactive"}</span></td>
              <td><div className="row-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(h.id); setForm({ name: h.name, color_hex: h.color_hex, logo_path: h.logo_path, is_active: h.is_active }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                <button className="btn btn-ghost btn-sm" onClick={() => toggle(h)}>{h.is_active ? "Deactivate" : "Activate"}</button>
                <button className="btn btn-danger btn-sm" onClick={() => remove(h)}>Delete</button>
              </div></td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  );
}
