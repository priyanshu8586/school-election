import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import Link from "next/link";
import { getElections } from "@/lib/database/public";

export const metadata: Metadata = { title: "Student portal" };
export const dynamic = "force-dynamic";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default async function StudentHome() {
  const { student, supabase } = await requireStudent();
  if (student.must_change_password) redirect("/student/change-password");
  const elections = await getElections();
  const active = elections.data.find((e) => e.status === "voting_open");
  // Read as the signed-in student: RLS returns public and students-only notices that are published and not expired.
  const { data: notices } = await supabase.from("announcements").select("id,title,body,published_at")
    .order("published_at", { ascending: false }).limit(5);

  return (
    <div className="container section stack">
      <p className="eyebrow">Student portal</p>
      <h1>Welcome, {student.full_name.split(" ")[0]}</h1>
      <section className="slip" aria-labelledby="cur">
        <span className="stamp">Your election</span>
        <h2 id="cur" style={{ marginTop: 12, fontSize: "1.3rem" }}>{active ? active.name : "No election is open for voting"}</h2>
        {active
          ? <><p className="muted">Voting closes {fmt(active.end_at)}.</p><Link className="btn btn-primary" href="/student/vote">Go to voting</Link></>
          : <p className="muted">When an election opens you will see it here. Check the schedule for dates.</p>}
      </section>
      <p><Link href="/student/help">Need help? Ask the assistant</Link></p>
      {notices && notices.length > 0 && (
        <section aria-labelledby="news" className="stack">
          <h2 id="news" style={{ fontSize: "1.2rem" }}>Announcements</h2>
          {notices.map((n) => (
            <article className="card" key={n.id}>
              <h3 style={{ fontSize: "1.05rem" }}>{n.title}</h3>
              <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.85rem" }}>{n.published_at ? fmt(n.published_at) : ""}</p>
              <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{n.body}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
