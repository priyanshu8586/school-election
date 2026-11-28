import type { Metadata } from "next";
export const metadata: Metadata = { title: "About the election" };

export default function About() {
  return (
    <div className="container section stack">
      <p className="eyebrow">About</p>
      <h1>About the school election</h1>
      <p>School Election Pro lets students choose their leaders online. Positions, houses and candidates are set by the school administrators, so every election reflects your school.</p>
      <h2>What makes it fair</h2>
      <ul>
        <li>Only students registered by the school can log in. Nobody can create their own voting account.</li>
        <li>Each student can vote once for each position they are eligible for.</li>
        <li>Voting opens and closes at the scheduled times. These are enforced by the server.</li>
        <li>Results are published only after the school authorises it, and are counted from recorded ballots.</li>
      </ul>
      <h2>Your privacy</h2>
      <p>The record that you voted and the record of what was chosen are kept in separate places with no link between them. Administrators cannot see how an individual voted.</p>
      <p className="muted">This is a practical secret-ballot design for school use. It is not end-to-end verifiable and has not been independently audited.</p>
    </div>
  );
}
