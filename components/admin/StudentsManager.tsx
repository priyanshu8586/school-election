"use client";
import { useMemo, useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Check, Field, Loading, Msg, PageHead, Select, useFetch } from "./ui";

type Cls = { id: string; name: string; sections: { id: string; name: string }[] };
type House = { id: string; name: string; is_active: boolean };
type Student = {
  id: string; student_code: string; full_name: string; class_id: string; section_id: string | null; house_id: string | null;
  account_status: string; is_eligible: boolean; classes: { name: string } | null; sections: { name: string } | null; houses: { name: string } | null;
};
type RowError = { row: number; field: string; message: string };
type Cred = { studentId: string; fullName: string; tempPassword: string };

/** Spreadsheet apps run text that starts with = + - @ as a formula; prefix with an apostrophe. */
const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const csvCell = (v: string) => `"${safeCell(v).replace(/"/g, '""')}"`;

export default function StudentsManager({ canManage, canReset }: { canManage: boolean; canReset: boolean }) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const list = useFetch<{ items: Student[]; total: number; pageSize: number }>(`/api/admin/students?page=${page}&pageSize=25${query ? `&q=${encodeURIComponent(query)}` : ""}`);
  const classes = useFetch<{ items: Cls[] }>("/api/admin/classes");
  const houses = useFetch<{ items: House[] }>("/api/admin/houses");

  const [form, setForm] = useState({ student_code: "", full_name: "", class_id: "", section_id: "", house_id: "", is_eligible: true });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [secret, setSecret] = useState<{ who: string; password: string } | null>(null);
  const [importState, setImportState] = useState<{ errors?: RowError[]; total?: number; message?: string; creds?: Cred[] } | null>(null);
  const [className, setClassName] = useState("");
  const [sec, setSec] = useState({ class_id: "", name: "" });

  const sections = useMemo(() => classes.data?.items.find((c) => c.id === form.class_id)?.sections ?? [], [classes.data, form.class_id]);
  const secretRowVisible = !!secret && !!list.data?.items.some((x) => x.student_code === secret.who);
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / (list.data?.pageSize ?? 25)));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null); setSecret(null);
    const r = await apiJson<{ studentId: string; tempPassword: string }>("POST", "/api/admin/students", {
      ...form, section_id: form.section_id || null, house_id: form.house_id || null,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setSecret({ who: r.data.studentId, password: r.data.tempPassword });
    setMsg({ kind: "ok", text: "Student added." });
    setForm({ ...form, student_code: "", full_name: "" }); list.reload();
  }
  async function patch(s: Student, body: Record<string, unknown>, ok: string) {
    const r = await apiJson("PATCH", `/api/admin/students/${s.id}`, body);
    setMsg(r.ok ? { kind: "ok", text: ok } : { kind: "error", text: r.error });
    if (r.ok) list.reload();
  }
  async function reset(s: Student) {
    if (!window.confirm(`Reset the password for ${s.full_name}? Their old password stops working immediately.`)) return;
    setSecret(null);
    const r = await apiJson<{ tempPassword: string }>("POST", `/api/admin/students/${s.id}/reset-password`);
    if (!r.ok) return setMsg({ kind: "error", text: r.error });
    setMsg(null); setSecret({ who: s.student_code, password: r.data.tempPassword });
  }
  async function addClass(e: React.FormEvent) {
    e.preventDefault();
    const r = await apiJson("POST", "/api/admin/classes", { kind: "class", name: className });
    setMsg(r.ok ? { kind: "ok", text: "Class added." } : { kind: "error", text: r.error });
    if (r.ok) { setClassName(""); classes.reload(); }
  }
  async function addSection(e: React.FormEvent) {
    e.preventDefault();
    const r = await apiJson("POST", "/api/admin/classes", { kind: "section", ...sec });
    setMsg(r.ok ? { kind: "ok", text: "Section added." } : { kind: "error", text: r.error });
    if (r.ok) { setSec({ ...sec, name: "" }); classes.reload(); }
  }

  async function importFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportState({ message: "Checking and importing…" }); setSecret(null);
    const fd = new FormData(); fd.append("file", file);
    try {
      const res = await fetch("/api/admin/students/import", { method: "POST", body: fd, credentials: "same-origin" });
      const body = await res.json().catch(() => ({}));
      if (res.status === 201) { setImportState({ message: `${body.imported} students imported.`, creds: body.credentials }); list.reload(); }
      else setImportState({ message: body.error ?? "Import failed.", errors: body.errors, total: body.totalErrors });
    } catch { setImportState({ message: "Could not reach the server. Nothing was imported." }); }
  }
  function downloadCreds(creds: Cred[]) {
    const text = ["student_id,full_name,temporary_password", ...creds.map((c) => [c.studentId, c.fullName, c.tempPassword].map(csvCell).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = "student-credentials.csv"; a.click(); URL.revokeObjectURL(a.href);
  }

  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Students" intro="Students log in with the Student ID and a temporary password you give them. They must choose a new password at first login." />

      {secret && !secretRowVisible && (
        <div className="notice stack" role="status" style={{ borderColor: "var(--accent)" }}>
          <strong>Temporary password for {secret.who}</strong>
          <SecretLine password={secret.password} onDone={() => setSecret(null)} />
        </div>
      )}
      {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}

      {canManage && (
        <>
          <form className="slip" onSubmit={add}>
            <h2 style={{ fontSize: "1.2rem" }}>Add a student</h2>
            <div className="form-grid">
              <Field label="Student ID">{(id) => <input id={id} value={form.student_code} required maxLength={40} autoComplete="off" onChange={(e) => setForm({ ...form, student_code: e.target.value })} />}</Field>
              <Field label="Full name">{(id) => <input id={id} value={form.full_name} required maxLength={150} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />}</Field>
              <Field label="Class">{(id) => (
                <Select id={id} value={form.class_id} required onChange={(e) => setForm({ ...form, class_id: e.target.value, section_id: "" })}>
                  <option value="">Choose a class</option>
                  {(classes.data?.items ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>)}</Field>
              <Field label="Section">{(id) => (
                <Select id={id} value={form.section_id} disabled={!sections.length} onChange={(e) => setForm({ ...form, section_id: e.target.value })}>
                  <option value="">No section</option>
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>)}</Field>
              <Field label="House">{(id) => (
                <Select id={id} value={form.house_id} onChange={(e) => setForm({ ...form, house_id: e.target.value })}>
                  <option value="">No house</option>
                  {(houses.data?.items ?? []).filter((h) => h.is_active).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </Select>)}</Field>
              <div className="wide"><Check label="Eligible to vote" checked={form.is_eligible} onChange={(v) => setForm({ ...form, is_eligible: v })} /></div>
            </div>
            <button className="btn btn-primary" disabled={busy} style={{ marginTop: 12 }}>{busy ? "Adding…" : "Add student"}</button>
          </form>

          <section className="card stack" aria-labelledby="imp">
            <h2 id="imp" style={{ fontSize: "1.2rem" }}>Import from CSV</h2>
            <p className="muted">Columns: <code>student_id</code>, <code>full_name</code>, <code>class</code> (required); <code>section</code>, <code>house</code> (optional). Class, section and house names must already exist. Up to 500 rows and 1 MB. If any row has an error, nothing is imported.</p>
            <input type="file" accept=".csv,text/csv" onChange={importFile} aria-label="Choose a CSV file" />
            {importState?.message && <Msg kind={importState.errors || !importState.creds ? "error" : "ok"}>{importState.message}</Msg>}
            {importState?.errors && (
              <div className="table-wrap"><table className="data">
                <caption className="muted" style={{ textAlign: "left" }}>Showing {importState.errors.length}{importState.total && importState.total > importState.errors.length ? ` of ${importState.total}` : ""} errors</caption>
                <thead><tr><th>Row</th><th>Field</th><th>Problem</th></tr></thead>
                <tbody>{importState.errors.map((er, i) => <tr key={i}><td>{er.row}</td><td>{er.field}</td><td>{er.message}</td></tr>)}</tbody>
              </table></div>
            )}
            {importState?.creds && (
              <div className="notice">
                <strong>Save the temporary passwords now.</strong>
                <span className="muted">They are not stored and cannot be shown again. Keep the file private and delete it after handing out the passwords.</span>
                <button className="btn btn-primary btn-sm" onClick={() => downloadCreds(importState.creds!)}>Download credentials (CSV)</button>
              </div>
            )}
          </section>

          <details>
            <summary>Classes and sections</summary>
            <div className="form-grid" style={{ marginTop: 12 }}>
              <form onSubmit={addClass} className="stack">
                <Field label="New class name">{(id) => <input id={id} value={className} required maxLength={50} onChange={(e) => setClassName(e.target.value)} />}</Field>
                <button className="btn btn-ghost btn-sm">Add class</button>
              </form>
              <form onSubmit={addSection} className="stack">
                <Field label="Class">{(id) => (
                  <Select id={id} value={sec.class_id} required onChange={(e) => setSec({ ...sec, class_id: e.target.value })}>
                    <option value="">Choose a class</option>
                    {(classes.data?.items ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>)}</Field>
                <Field label="New section name">{(id) => <input id={id} value={sec.name} required maxLength={20} onChange={(e) => setSec({ ...sec, name: e.target.value })} />}</Field>
                <button className="btn btn-ghost btn-sm">Add section</button>
              </form>
            </div>
          </details>
        </>
      )}

      <form onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q); }} role="search" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="field" style={{ flex: "1 1 240px", margin: 0 }}>
          <label htmlFor="sq">Search by name or Student ID</label>
          <input id="sq" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} />
        </div>
        <button className="btn btn-ghost">Search</button>
      </form>

      {list.loading ? <Loading /> : list.error ? <Msg kind="error">{list.error}</Msg> : !list.data?.items.length ? <div className="notice"><strong>No students found.</strong></div> : (
        <>
          <div className="table-wrap"><table className="data">
            <thead><tr><th>Student</th><th>Class</th><th>House</th><th>Account</th><th>Voting</th><th>Actions</th><th>Password</th></tr></thead>
            <tbody>{list.data.items.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.full_name}</strong><br /><span className="muted">{s.student_code}</span></td>
                <td>{s.classes?.name}{s.sections ? ` ${s.sections.name}` : ""}</td>
                <td>{s.houses?.name ?? "—"}</td>
                <td><span className={`badge ${s.account_status === "active" ? "ok" : ""}`}>{s.account_status}</span></td>
                <td><span className={`badge ${s.is_eligible ? "ok" : ""}`}>{s.is_eligible ? "Eligible" : "Not eligible"}</span></td>
                <td><div className="row-actions">
                  {canManage && <button className="btn btn-ghost btn-sm" onClick={() => patch(s, { account_status: s.account_status === "active" ? "suspended" : "active" }, s.account_status === "active" ? "Account suspended." : "Account activated.")}>{s.account_status === "active" ? "Suspend" : "Activate"}</button>}
                  {canManage && <button className="btn btn-ghost btn-sm" onClick={() => patch(s, { is_eligible: !s.is_eligible }, "Eligibility updated.")}>{s.is_eligible ? "Make ineligible" : "Make eligible"}</button>}
                  {canReset && <button className="btn btn-ghost btn-sm" onClick={() => reset(s)}>Forgot password</button>}
                </div></td>
                <td>{secret?.who === s.student_code ? <SecretLine password={secret.password} onDone={() => setSecret(null)} /> : <span className="muted" aria-label="No password shown">—</span>}</td>
              </tr>))}
            </tbody></table></div>
          <p className="muted" style={{ margin: 0 }}>The Password column fills only after you press &quot;Forgot password&quot; (or add a student) and is never stored. Press &quot;Forgot password&quot; again to get a new one.</p>
          <nav aria-label="Pagination" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="muted">Page {page} of {pages}</span>
            <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        </>
      )}
    </div>
  );
}

/** Freshly generated temporary password, held only in this browser tab's memory. It is never stored, so it disappears on refresh. */
function SecretLine({ password, onDone }: { password: string; onDone: () => void }) {
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  async function copy() {
    try { await navigator.clipboard.writeText(password); setCopied("ok"); } catch { setCopied("fail"); }
  }
  return (
    <div className="stack" style={{ gap: 6, minWidth: 150 }}>
      <code style={{ fontSize: "1.1rem", userSelect: "all", wordBreak: "break-all" }}>{password}</code>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied === "ok" ? "Copied" : "Copy"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>Hide</button>
      </div>
      {copied === "fail" && <span className="muted" role="status">Could not copy. Press and hold the password to copy it.</span>}
    </div>
  );
}
