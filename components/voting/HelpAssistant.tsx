"use client";
import Link from "next/link";
import { useState } from "react";
import { apiJson } from "@/components/shared/postJson";

export default function HelpAssistant() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ text: string; error?: boolean } | null>(null);
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (busy || q.trim().length < 2) return;
    setBusy(true); setOut(null);
    const r = await apiJson<{ answer: string }>("POST", "/api/student/assistant", { message: q });
    setBusy(false);
    setOut(r.ok ? { text: r.data.answer } : { text: r.error, error: true });
  }
  return (
    <div className="container section stack">
      <p className="eyebrow">Student portal</p>
      <h1>Help</h1>
      <p className="muted">Ask how voting works, when it closes, or what a position does. This assistant is AI and can make mistakes. It will not tell you who to vote for or who will win. Do not type your password or other personal details.</p>
      <form className="slip" onSubmit={ask}>
        <div className="field">
          <label htmlFor="q">Your question</label>
          <textarea id="q" className="textarea" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn btn-primary" disabled={busy || q.trim().length < 2}>{busy ? "Thinking…" : "Ask"}</button>
      </form>
      <div aria-live="polite">
        {out && <p className="notice" style={{ whiteSpace: "pre-wrap", borderColor: out.error ? "var(--danger)" : "var(--border)" }} role={out.error ? "alert" : undefined}>{out.text}</p>}
      </div>
      <p><Link href="/student">← Back to the portal</Link></p>
    </div>
  );
}
