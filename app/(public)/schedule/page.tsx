import type { Metadata } from "next";
import { getElections } from "@/lib/database/public";
import NotConnected from "@/components/public/NotConnected";
import Empty from "@/components/public/Empty";

export const metadata: Metadata = { title: "Election schedule" };
export const revalidate = 60;
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" });

export default async function Schedule() {
  const r = await getElections();
  return (
    <div className="container section stack">
      <p className="eyebrow">Schedule</p>
      <h1>Election schedule</h1>
      {!r.configured ? <NotConnected what="The schedule" /> : r.error ? <Empty title={r.error} /> :
        r.data.length === 0 ? <Empty title="No elections are scheduled yet." /> : (
          <div className="stack">
            {r.data.map((e) => (
              <div className="card" key={e.id}>
                <h2 style={{ fontSize: "1.3rem" }}>{e.name}</h2>
                <p><strong>Opens:</strong> {fmt(e.start_at)}<br /><strong>Closes:</strong> {fmt(e.end_at)}</p>
                <span className="pill-status">{e.status.replace(/_/g, " ")}</span>
              </div>
            ))}
          </div>
        )}
      <p className="muted">Times are shown in your device&apos;s local time zone. Voting opens and closes at the times set by the server.</p>
    </div>
  );
}
