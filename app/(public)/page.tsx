import Link from "next/link";
import { getAnnouncements, getElections } from "@/lib/database/public";
import NotConnected from "@/components/public/NotConnected";
import Countdown from "@/components/shared/Countdown";

export const revalidate = 60;

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default async function Home() {
  const [elections, news] = await Promise.all([getElections(), getAnnouncements()]);
  const live = elections.data.find((e) => e.status === "voting_open") ?? elections.data.find((e) => e.status !== "archived");

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="reveal">
            <p className="hero-note">Be heard, one vote at a time.</p>
            <p className="eyebrow">Student elections, done properly</p>
            <h1>Every student gets one voice. One vote. One secret ballot.</h1>
            <p className="lead">Review the candidates, learn how voting works, and cast your vote securely from any device when your election opens.</p>
            <div className="cta-row">
              <Link className="btn btn-primary" href="/login">Student login</Link>
              <Link className="btn btn-ghost" href="/candidates">Meet the candidates</Link>
            </div>
          </div>
          <aside className="slip reveal" aria-label="Current election">
            <span className="stamp">Current election</span>
            {!elections.configured ? (
              <p className="muted" style={{ marginTop: 12 }}>Election data is not connected yet.</p>
            ) : live ? (
              <div style={{ marginTop: 12 }}>
                <h2 style={{ fontSize: "1.8rem" }}>{live.name}</h2>
                {live.status === "voting_open" ? (
                  <Countdown to={live.end_at} label={`Time left to vote in ${live.name}`} doneText="Voting time is over." />
                ) : new Date(live.start_at).getTime() > Date.now() ? (
                  <Countdown to={live.start_at} label={`Time until voting opens in ${live.name}`} doneText="Voting is about to open." />
                ) : null}
                <p className="muted">Voting: {fmt(live.start_at)} to {fmt(live.end_at)}</p>
                <span className="pill-status">{live.status.replace(/_/g, " ")}</span>
              </div>
            ) : (
              <p className="muted" style={{ marginTop: 12 }}>No election is scheduled right now.</p>
            )}
          </aside>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>How voting works</h2>
          <ol className="steps">
            <li>Log in with the Student ID and password your school gave you.</li>
            <li>Choose a position and read each candidate&apos;s profile.</li>
            <li>Select one candidate and confirm your choice.</li>
            <li>Your vote is recorded without your name attached to it.</li>
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>Announcements</h2>
          {!news.configured ? <NotConnected what="Announcements" /> :
            news.data.length === 0 ? <div className="notice" role="status"><strong>No announcements yet.</strong></div> : (
              <div className="grid cols-2">
                {news.data.map((a) => (
                  <article className="card" key={a.id}>
                    <p className="muted" style={{ margin: 0 }}>{fmt(a.published_at)}</p>
                    <h3>{a.title}</h3>
                    <p style={{ whiteSpace: "pre-line" }}>{a.body}</p>
                  </article>
                ))}
              </div>
            )}
        </div>
      </section>
    </>
  );
}
