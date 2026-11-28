"use client";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Field, Msg, PageHead, Select, TextArea, useFetch } from "./ui";

type El = { id: string; name: string; status: string };
type Draft = { draft: string; refused: boolean; note: string };

export default function AssistantTools() {
  const list = useFetch<{ items: El[] }>("/api/admin/elections");
  const [election, setElection] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [out, setOut] = useState<{ which: string; text: string; note?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const published = (list.data?.items ?? []).filter((e) => e.status !== "draft");

  async function go(feature: "announcement_draft" | "turnout_summary") {
    if (busy) return;
    setBusy(feature); setErr(null); setOut(null);
    const body = feature === "announcement_draft" ? { feature, topic, ...(election ? { electionId: election } : {}) } : { feature, electionId: election };
    const r = await apiJson<Draft>("POST", "/api/admin/ai", body);
    setBusy(null);
    if (!r.ok) return setErr(r.error);
    setOut({ which: feature, text: r.data.draft, note: r.data.note });
  }
  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="AI assistant" intro="Drafting help only. It sees election dates, rules, positions and turnout totals. It never sees student details, votes or results, and it will not recommend candidates or decide winners. Always check what it writes." />
      <Field label="Election (optional for announcements)">{(i) => <Select id={i} value={election} onChange={(e) => setElection(e.target.value)}><option value="">None</option>{published.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>}</Field>
      <section className="card">
        <h2 style={{ fontSize: "1.2rem" }}>Draft an announcement</h2>
        <Field label="What is it about?">{(i) => <TextArea id={i} value={topic} maxLength={400} onChange={(e) => setTopic(e.target.value)} />}</Field>
        <button className="btn btn-primary" disabled={!!busy || topic.trim().length < 3} onClick={() => go("announcement_draft")}>{busy === "announcement_draft" ? "Drafting…" : "Draft"}</button>
      </section>
      <section className="card">
        <h2 style={{ fontSize: "1.2rem" }}>Summarise turnout</h2>
        <p className="muted">Uses the counts shown on the dashboard for the selected election.</p>
        <button className="btn btn-primary" disabled={!!busy || !election} onClick={() => go("turnout_summary")}>{busy === "turnout_summary" ? "Summarising…" : "Summarise"}</button>
      </section>
      {err && <Msg kind="error">{err}</Msg>}
      {out && (
        <section className="slip" aria-live="polite">
          <h2 style={{ fontSize: "1.1rem" }}>Draft</h2>
          <textarea className="textarea" readOnly value={out.text} rows={8} aria-label="AI draft" />
          {out.note && <p className="muted" style={{ marginBottom: 0 }}>{out.note}</p>}
        </section>
      )}
    </div>
  );
}
