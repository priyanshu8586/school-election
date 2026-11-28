"use client";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Field, Loading, Msg, PageHead, Select, useFetch } from "./ui";

type Row = { id: number; action: string; created_at: string; detail: Record<string, unknown>; entity_type?: string | null; actor_admin?: string | null; admin_id?: string | null };
type Page = { items: Row[]; next: string | null };
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" });
const short = (id?: string | null) => (id ? id.slice(0, 8) : "system");

export default function AuditLog() {
  const [source, setSource] = useState<"election" | "activity">("election");
  const first = useFetch<Page>(`/api/admin/audit?source=${source}`);
  const [more, setMore] = useState<Row[]>([]);
  const [next, setNext] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const rows = [...(first.data?.items ?? []), ...more];
  const cursor = next === undefined ? first.data?.next ?? null : next;

  async function loadMore() {
    if (!cursor) return;
    const r = await apiJson<Page>("GET", `/api/admin/audit?source=${source}&before=${encodeURIComponent(cursor)}`);
    if (!r.ok) return setErr(r.error);
    setMore((m) => [...m, ...r.data.items]); setNext(r.data.next);
  }
  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Audit log" intro="Append-only records of election stages, results, ties and admin actions. Nothing here shows who voted for whom. Admins appear by a short ID." />
      <Field label="Log">{(i) => <Select id={i} value={source} onChange={(e) => { setSource(e.target.value as typeof source); setMore([]); setNext(undefined); setErr(null); }}><option value="election">Election events</option><option value="activity">Admin activity</option></Select>}</Field>
      {err && <Msg kind="error">{err}</Msg>}
      {first.loading ? <Loading /> : first.error ? <Msg kind="error">{first.error}</Msg> : rows.length === 0 ? <div className="notice"><strong>No entries yet.</strong></div> : (
        <div className="table-wrap"><table className="data">
          <caption className="sr-only">Audit entries, newest first</caption>
          <thead><tr><th scope="col">When</th><th scope="col">Action</th><th scope="col">By</th><th scope="col">Details</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}><td>{fmt(r.created_at)}</td><th scope="row">{r.action.replace(/_/g, " ")}</th><td><code>{short(r.actor_admin ?? r.admin_id)}</code></td>
              <td><code style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{JSON.stringify(r.detail)}</code></td></tr>))}
          </tbody></table></div>
      )}
      {cursor && <button className="btn btn-ghost" onClick={loadMore}>Load older entries</button>}
    </div>
  );
}
