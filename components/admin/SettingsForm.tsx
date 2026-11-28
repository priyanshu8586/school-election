"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/components/shared/postJson";
import { Field, Loading, Msg, PageHead, useFetch } from "./ui";

export default function SettingsForm() {
  const { data, error, loading } = useFetch<{ item: { name: string; slug: string } }>("/api/admin/settings");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  useEffect(() => { if (data) setName(data.item.name); }, [data]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    const r = await apiJson("PATCH", "/api/admin/settings", { name });
    setBusy(false);
    setMsg(r.ok ? { kind: "ok", text: "School name saved." } : { kind: "error", text: r.error });
  }
  return (
    <div className="container section stack">
      <PageHead eyebrow="Admin" title="Settings" intro="Only a super admin can change these." />
      {loading ? <Loading /> : error ? <Msg kind="error">{error}</Msg> : (
        <form className="slip" onSubmit={save}>
          <Field label="School name">{(i) => <input id={i} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={200} />}</Field>
          <p className="muted">Site address key: <code>{data?.item.slug}</code> (fixed).</p>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
        </form>
      )}
    </div>
  );
}
