import type { Metadata } from "next";
export const metadata: Metadata = { title: "Voting guidelines" };

export default function Guidelines() {
  return (
    <div className="container section stack">
      <p className="eyebrow">Guidelines</p>
      <h1>How to vote</h1>
      <ol className="steps">
        <li>Log in with your school Student ID and password. If you forgot it, ask your school staff to reset it.</li>
        <li>Open the active election and pick a position.</li>
        <li>Read each candidate&apos;s profile. The house is shown where the position needs one.</li>
        <li>Select one candidate and check the confirmation screen.</li>
        <li>Confirm. Your vote is final and cannot be changed or repeated.</li>
        <li>Repeat for every position you are eligible for, then log out.</li>
      </ol>
      <h2>Rules</h2>
      <ul>
        <li>One vote per student for each position.</li>
        <li>You can only vote while the election is open.</li>
        <li>Never share your password. Nobody from the school will ask for it.</li>
        <li>Nobody can see who you voted for, including you after you confirm.</li>
      </ul>
    </div>
  );
}
