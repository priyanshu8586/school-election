"use client";
import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loading, Msg, useFetch } from "./ui";

type Row = { label: string; eligible: number; voted: number };
type Dash = {
  stats: Record<string, number>;
  elections: { id: string; name: string; status: string }[];
  selected: { id: string; name: string; status: string } | null;
  participation: { eligible: number; voted: number; rate: number; byClass: Row[]; bySection: Row[]; byPosition: Row[] };
  activity: { hour: string; ballots: number }[];
};

const CARDS: [string, string][] = [
  ["total_students", "Students"], ["eligible_voters", "Eligible voters"], ["total_candidates", "Approved candidates"],
  ["total_positions", "Active positions"], ["total_houses", "Active houses"], ["active_elections", "Active elections"],
  ["completed_elections", "Completed elections"], ["total_ballots", "Ballots cast"],
];
const pct = (v: number, e: number) => (e > 0 ? Math.round((v / e) * 1000) / 10 : 0);
const hourLabel = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric" });

/** Ranked horizontal bars, one hue. A table view carries every figure for screen readers and keyboard users. */
function RateBars({ title, rows, note }: { title: string; rows: Row[]; note?: string }) {
  const [table, setTable] = useState(false);
  return (
    <section className="card" aria-label={title}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <h3 style={{ fontSize: "1.05rem", margin: 0 }}>{title}</h3>
        {rows.length > 0 && <button type="button" className="btn btn-ghost btn-sm" aria-pressed={table} onClick={() => setTable((t) => !t)}>{table ? "Show chart" : "Show table"}</button>}
      </div>
      {note && <p className="muted" style={{ margin: "4px 0 12px", fontSize: "0.9rem" }}>{note}</p>}
      {rows.length === 0 ? <p className="muted">No data yet.</p> : table ? (
        <div className="table-wrap"><table className="data">
          <caption className="sr-only">{title}</caption>
          <thead><tr><th scope="col">Name</th><th scope="col">Eligible</th><th scope="col">Voted</th><th scope="col">Rate</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.eligible}</td><td>{r.voted}</td><td>{pct(r.voted, r.eligible)}%</td></tr>)}</tbody>
        </table></div>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
          {rows.map((r) => {
            const p = pct(r.voted, r.eligible);
            return (
              <li key={r.label} title={`${r.label}: ${r.voted} of ${r.eligible} (${p}%)`}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.92rem" }}>
                  <span>{r.label}</span><strong>{p}% <span className="muted" style={{ fontWeight: 400 }}>({r.voted}/{r.eligible})</span></strong>
                </div>
                <div role="img" aria-label={`${r.label}: ${p}% voted`} style={{ height: 10, borderRadius: 999, background: "var(--surface-2)", marginTop: 4 }}>
                  <div style={{ width: `${Math.min(100, p)}%`, height: "100%", borderRadius: 999, background: "var(--primary)" }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Activity({ data }: { data: Dash["activity"] }) {
  const [table, setTable] = useState(false);
  const rows = data.map((d) => ({ ...d, label: hourLabel(d.hour) }));
  return (
    <section className="card" aria-label="Voting activity over time">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <h3 style={{ fontSize: "1.05rem", margin: 0 }}>Ballots per hour</h3>
        {rows.length > 0 && <button type="button" className="btn btn-ghost btn-sm" aria-pressed={table} onClick={() => setTable((t) => !t)}>{table ? "Show chart" : "Show table"}</button>}
      </div>
      <p className="muted" style={{ margin: "4px 0 12px", fontSize: "0.9rem" }}>Times are rounded to the hour on purpose, so a ballot cannot be matched to a moment.</p>
      {rows.length === 0 ? <p className="muted">No ballots yet.</p> : table ? (
        <div className="table-wrap"><table className="data">
          <caption className="sr-only">Ballots per hour</caption>
          <thead><tr><th scope="col">Hour</th><th scope="col">Ballots</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.hour}><th scope="row">{r.label}</th><td>{r.ballots}</td></tr>)}</tbody>
        </table></div>
      ) : (
        <div style={{ height: 240 }} role="img" aria-label={`Area chart of ballots per hour, ${rows.length} hours. Use Show table for exact values.`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 12 }} stroke="var(--border)" minTickGap={24} />
              <YAxis allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 12 }} stroke="var(--border)" />
              <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)" }} labelStyle={{ color: "var(--muted)" }} itemStyle={{ color: "var(--text)", fontWeight: 700 }} formatter={(v) => [String(v), "Ballots"]} />
              <Area type="monotone" dataKey="ballots" stroke="var(--primary)" strokeWidth={2} fill="var(--primary)" fillOpacity={0.1} dot={{ r: 4, fill: "var(--primary)", stroke: "var(--surface)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function DashboardView() {
  const [election, setElection] = useState("");
  const { data, error, loading } = useFetch<Dash>(`/api/admin/dashboard${election ? `?election=${encodeURIComponent(election)}` : ""}`);
  if (error) return <Msg kind="error">{error}</Msg>;
  if (!data) return <Loading />;
  const p = data.participation;
  return (
    <div className="stack" aria-busy={loading}>
      <ul className="stat-grid" aria-label="School totals">
        {CARDS.map(([k, label]) => (<li key={k} className="stat"><span className="stat-value">{(data.stats[k] ?? 0).toLocaleString("en-IN")}</span><span className="muted">{label}</span></li>))}
      </ul>

      {data.elections.length === 0 ? <p className="notice">No published elections yet. Participation charts appear once an election leaves draft.</p> : (
        <>
          <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="dash-election">Election</label>
              <select id="dash-election" className="select" value={data.selected?.id ?? ""} onChange={(e) => setElection(e.target.value)}>
                {data.elections.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.status.replace(/_/g, " ")})</option>)}
              </select>
            </div>
            <p style={{ margin: 0 }}><strong>{p.rate}%</strong> turnout · {p.voted} of {p.eligible} eligible students have voted</p>
          </div>
          <div className="grid-2">
            <RateBars title="Turnout by class" rows={p.byClass} />
            <RateBars title="Turnout by section" rows={p.bySection} />
            <RateBars title="Participation by position" rows={p.byPosition} note="Share of eligible students who voted or abstained in each position." />
            <Activity data={data.activity} />
          </div>
        </>
      )}
      <p className="muted" style={{ fontSize: "0.9rem" }}>These are counts only. No screen shows who voted for whom, and open elections show no candidate tallies.</p>
    </div>
  );
}
