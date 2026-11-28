import type { Metadata } from "next";
export const metadata: Metadata = { title: "Help Center" };

const faqs = [
  ["I forgot my password.", "Ask your school office. Authorised staff can reset it for you; you will be asked to choose a new one at your next login."],
  ["I cannot see a position I expected.", "Some positions are only open to certain classes. If you think you should be eligible, ask your school office."],
  ["Can I change my vote?", "No. Votes are final once confirmed, and nobody can modify them."],
  ["Can anyone see who I voted for?", "No individual choices are shown to students or administrators. Your vote and your identity are stored separately. This is a practical design for school elections; it is not end-to-end verifiable and has not been independently audited."],
  ["Why can't I vote right now?", "Voting works only between the opening and closing time of the election. Check the Schedule page."],
  ["Does the AI assistant tell me who to vote for?", "No. It never recommends or compares candidates by preference."],
];

export default function Help() {
  return (
    <div className="container section stack">
      <p className="eyebrow">Help</p>
      <h1>Help Center</h1>
      <div>
        {faqs.map(([q, a]) => (
          <details key={q}><summary>{q}</summary><p style={{ marginTop: 8 }}>{a}</p></details>
        ))}
      </div>
    </div>
  );
}
