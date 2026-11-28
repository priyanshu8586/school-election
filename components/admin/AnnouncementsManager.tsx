"use client";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Field, Loading, Msg, PageHead, Select, TextArea, useFetch } from "./ui";

type Item = { id: string; kind: string; audience: string; title: string; body: string; published_at: string | null; expires_at: string | null };
const KINDS = ["general", "election", "reminder", "schedule_update", "voting_closed", "results"];
const EMPTY = { title: "", body: "", kind: "general", audience: "public", when: "now" as "now" | "schedule" | "draft", publish_at: "", expires_at: "" };
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
function state(a: Item) {
  if (!a.published_at) return "Draft";
  const now = Date.now();
  if (new Date(a.published_at).getTime() > now) return "Scheduled";
  if (a.expires_at && new Date(a.expires_at).getTime() <= now) return "Expired";
  return "Live";
}

export default function AnnouncementsManager() {
  const { data, error, loading, reload } = useFetch<{ items: Item[] }>("/api/admin/announcements");
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (f.when === "schedule" && !f.publish_at) return setMsg({ kind: "error", text: "Choose when to publish." });
    setBusy(true); setMsg(null);
    const published_at = f.when === "draft" ? null : f.when === "now" ? new Date().toISOString() : new Date(f.publish_at).toISOString();
    const r = await apiJson("POST", "/api/admin/announcements", {
      title: f.title, body: f.body, kind: f.kind, audience: f.audience, published_at,
      expires_at: f.expires_at ? new Date(f.expires_at).toISOString() : null,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg({ kind: "ok", text: f.when === "draft" ? "Draft saved." : f.when === "now" ? "Published." : "Scheduled." });
    setF(EMPTY); reload();
  }
  async function publishNow(a: Item) {
    const r = await apiJson("PATCH", `/api/admin/announcements/${a.id}`, { published_at: new Date().toISOString(), expires_at: null });
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    reload();
  }
  async function remove(a: Item) {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    const r = await apiJson("DELETE", `/api/admin/announcements/${a.id}`);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    reload();
  }

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Announcements" intro="Public notices appear on the home page. Student notices appear only in the signed-in student portal." />
      <form className="slip" onSubmit={save}>
        <h2 style={{ fontSize: "1.2rem" }}>New announcement</h2>
        <div className="form-grid">
          <div className="wide"><Field label="Title">{(i) => <input id={i} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required minLength={3} maxLength={200} />}</Field></div>
          <div className="wide"><Field label="Message">{(i) => <TextArea id={i} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} required maxLength={5000} />}</Field></div>
          <Field label="Type">{(i) => <Select id={i} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map((k) => <option key={k} value={k}>{k.replace(/_/g, " ")}</option>)}</Select>}</Field>
          <Field label="Audience">{(i) => <Select id={i} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}><option value="public">Public (everyone)</option><option value="students">Signed-in students only</option></Select>}</Field>
          <Field label="Publishing">{(i) => <Select id={i} value={f.when} onChange={(e) => setF({ ...f, when: e.target.value as typeof f.when })}><option value="now">Publish now</option><option value="schedule">Schedule</option><option value="draft">Save as draft</option></Select>}</Field>
          {f.when === "schedule" && <Field label="Publish at">{(i) => <input id={i} type="datetime-local" value={f.publish_at} onChange={(e) => setF({ ...f, publish_at: e.target.value })} required />}</Field>}
          <Field label="Expires (optional)">{(i) => <input id={i} type="datetime-local" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} />}</Field>
        </div>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
      </form>

      {loading ? <Loading /> : error ? <Msg kind="error">{error}</Msg> : !data?.items.length ? <div className="notice"><strong>No announcements yet.</strong></div> : (
        <div className="table-wrap"><table className="data">
          <caption className="sr-only">Announcements</caption>
          <thead><tr><th scope="col">Title</th><th scope="col">Audience</th><th scope="col">State</th><th scope="col">Publishes</th><th scope="col">Expires</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.items.map((a) => (
            <tr key={a.id}>
              <th scope="row">{a.title}</th><td>{a.audience}</td><td><span className="badge">{state(a)}</span></td>
              <td>{a.published_at ? fmt(a.published_at) : "—"}</td><td>{a.expires_at ? fmt(a.expires_at) : "—"}</td>
              <td><div className="row-actions">
                {state(a) !== "Live" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => publishNow(a)}>Publish now</button>}
                <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(a)}>Delete</button>
              </div></td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  );
}
