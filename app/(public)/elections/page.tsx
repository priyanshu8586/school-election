import type { Metadata } from "next";
import { getElections } from "@/lib/database/public";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Election information" };
export const revalidate = 60;
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default async function Elections() {
  const r = await getElections();
  return (
    <div className="container section stack">
      <p className="eyebrow">Elections</p>
      <h1>Election information</h1>
      {!r.configured ? <NotConnected what="Elections" /> : r.error ? <Empty title={r.error} hint="Please try again shortly." /> :
        r.data.length === 0 ? <Empty title="No elections have been announced yet." /> : (
          <div className="grid cols-2">
            {r.data.map((e) => (
              <article className="slip" key={e.id}>
                <span className="stamp">{e.status.replace(/_/g, " ")}</span>
                <h2 style={{ marginTop: 12 }}>{e.name}</h2>
                {e.description && <p style={{ whiteSpace: "pre-line" }}>{e.description}</p>}
                <p className="muted">{fmt(e.start_at)} to {fmt(e.end_at)}</p>
                {e.rules_text && <details><summary>Election rules</summary><p style={{ whiteSpace: "pre-line", marginTop: 8 }}>{e.rules_text}</p></details>}
              </article>
            ))}
          </div>
        )}
    </div>
  );
}
