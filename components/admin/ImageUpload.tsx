"use client";
import { useState } from "react";
import { uploadImage } from "@/components/shared/postJson";
import { assetUrl } from "@/lib/assets";

/** Uploads through the server (type-checked, re-encoded, EXIF stripped) and reports the stored path. */
export default function ImageUpload({ id, kind, value, onChange }: { id: string; kind: string; value: string | null; onChange: (path: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const url = assetUrl(value);
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true); setErr(null);
    const r = await uploadImage(f, kind);
    if (r.ok) onChange(r.data.path); else setErr(r.error);
    setBusy(false);
  }
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img className="thumb" src={url} alt="Uploaded preview" /> : <span className="thumb" aria-hidden="true" />}
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={busy} style={{ maxWidth: 260 }} />
      {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>Remove</button>}
      <span className="muted" style={{ fontSize: "0.85rem" }}>{busy ? "Uploading…" : "JPEG, PNG or WebP, up to 2 MB."}</span>
      {err && <span role="alert" style={{ color: "var(--danger)", width: "100%" }}>{err}</span>}
    </div>
  );
}
