# Recovery runbook

Written from the design; **none of these procedures has been rehearsed**. Rehearse them on staging before election day.

## Principles
- Ballots are append-only; never edit or delete them to "fix" a problem. If votes are wrong, record the decision in the audit trail and rerun the election rather than altering ballots.
- Prefer the app's own actions (stage buttons, tie decisions, unpublish) over manual SQL. Where SQL is unavoidable, two people watch, and the statement is saved with the incident notes.
- Never put service-role keys, passwords or database URLs in chat, tickets or screenshots.

## Backups
- Enable Supabase daily backups (or point-in-time recovery if your plan has it). Download a copy before election day, before opening voting, and after closing.
- A restore brings back **both** identity-side and ballot-side tables at the same point; do not restore only one side.
- Keep backups encrypted and access-limited; a backup contains voter-eligibility rows and ballots (separately keyed, but in one file).

## Scenarios
**Voting is open and the site is down.** Votes already cast are committed. Students cannot vote; they can retry when it is back. Voting is refused after the scheduled end time, so if the outage ran past it, an admin must edit nothing (details lock after voting starts). Decide as a school whether to rerun or accept; do not alter the end time in SQL without a recorded decision.

**A student says their vote failed.** They see an error and no vote is recorded for that position unless they got the "recorded" screen. A position they already voted in shows as completed in their portal; they cannot vote again. Nothing reveals their choice.

**Someone suspects a duplicate or tampered vote.** Duplicate votes are impossible by constraint (one authorization per student per position). Check `election_audit_logs` (Admin > Audit log) for status changes, finalizations, tie decisions. Compare turnout counts on the dashboard with the number of authorizations consumed.

**Wrong results were published.** A results manager clicks Unpublish (returns the election to "voting closed" and hides results), fixes the cause (for example settles a tie correctly), recalculates, and publishes again. Both actions are logged. Announce the correction.

**Recalculation cleared a tie decision.** It is expected; decisions remain in the audit log (`tie_resolved` entries with reason). Re-enter the decision.

**Admin account lost or locked.** Another super admin deactivates the account (there is no screen for this yet: use SQL on `admins.is_active`, with two people watching) and creates a new one. If no super admin remains, run `scripts/bootstrap-admin.mjs` again on a trusted machine for a new super admin. Lost authenticator device: the TOTP factor has to be removed from that user in Supabase (check the current dashboard or API for how; this was not tried), after which the admin re-enrols at next login.

**Student forgot the password.** A credential manager resets it (Students page). A temporary password is shown once and must be changed at first login.

**Service-role key exposed.** Rotate it in Supabase immediately, update host secrets, redeploy, then review `admin_activity_logs` and Supabase auth logs for the exposure window. Rotate `CRON_SECRET` and `AI_API_KEY` too if they were in the same place.

**AI provider outage or abuse.** Clear `AI_API_KEY` (or any of the three AI variables) and redeploy; the assistants switch off and nothing else is affected.

**Data deletion request (a student leaves).** Deactivate the account rather than deleting a student who is a candidate or voter in a past election; deleting a student who has candidacies, eligibility or authorizations is refused by `on delete restrict` foreign keys. Agree a retention and anonymisation policy with the school; it has not been implemented as code.

## After any incident
Write down what happened, who did what, which statements were run, and what changed. Add the lesson to this file.
