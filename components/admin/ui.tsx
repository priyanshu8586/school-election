"use client";
import { useCallback, useEffect, useId, useState } from "react";
import { apiJson } from "@/components/shared/postJson";

export function useFetch<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(url !== null);
  const reload = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    const r = await apiJson<T>("GET", url);
    if (r.ok) { setData(r.data); setError(null); } else setError(r.error);
    setLoading(false);
  }, [url]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload };
}

export function Msg({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  return <p role={kind === "error" ? "alert" : "status"} className="notice" style={{ borderColor: kind === "error" ? "var(--danger)" : "var(--accent)", color: kind === "error" ? "var(--danger)" : "var(--text)", marginTop: 12 }}>{children}</p>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="muted" style={{ margin: "6px 0 0", fontSize: "0.9rem" }}>{hint}</p>}
    </div>
  );
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 600, minHeight: 44 }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ width: 22, height: 22, minHeight: 0 }} />
      {label}
    </label>
  );
}

export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className="select" />;
export const TextArea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className="textarea" />;

export function PageHead({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) {
  return (<><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{intro && <p className="muted">{intro}</p>}</>);
}

export function Loading() { return <p role="status" className="muted">Loading…</p>; }
