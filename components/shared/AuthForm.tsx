"use client";
import { useId, useState } from "react";
import { postJson } from "./postJson";

type Field = { name: string; label: string; type?: string; autoComplete: string; hint?: string; minLength?: number };

/** Small accessible form: busy state blocks double submit; errors are announced. */
export default function AuthForm<T extends object>({
  endpoint, fields, submitLabel, onSuccess,
}: {
  endpoint: string; fields: Field[]; submitLabel: string;
  onSuccess: (data: T) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    const form = new FormData(e.currentTarget);
    const payload = Object.fromEntries(fields.map((f) => [f.name, String(form.get(f.name) ?? "")]));
    const r = await postJson<T>(endpoint, payload);
    if (r.ok) { onSuccess(r.data); return; }
    setError(r.error); setBusy(false);
  }

  return (
    <form className="slip" onSubmit={submit} noValidate>
      {fields.map((f) => (
        <div className="field" key={f.name}>
          <label htmlFor={`${id}-${f.name}`}>{f.label}</label>
          <input id={`${id}-${f.name}`} name={f.name} type={f.type ?? "text"} autoComplete={f.autoComplete} required minLength={f.minLength}
            aria-describedby={f.hint ? `${id}-${f.name}-hint` : undefined} autoCapitalize="none" spellCheck={false} />
          {f.hint && <p id={`${id}-${f.name}-hint`} className="muted" style={{ margin: "6px 0 0", fontSize: "0.9rem" }}>{f.hint}</p>}
        </div>
      ))}
      <div role="alert" aria-live="assertive" style={{ minHeight: error ? undefined : 0 }}>
        {error && <p className="notice" style={{ marginTop: 16, borderColor: "var(--danger)", color: "var(--danger)" }}>{error}</p>}
      </div>
      <button className="btn btn-primary" type="submit" disabled={busy} style={{ marginTop: 16, width: "100%" }}>{busy ? "Please wait…" : submitLabel}</button>
    </form>
  );
}
