# Known limitations

Plain list of what is missing, unproven or deliberately limited.

## Never verified
- **No real Supabase project was used.** Auth, MFA, Storage, service-role calls and RLS through PostgREST have never run. All SQL was tested on a plain PostgreSQL 16 with a stub of Supabase's roles, `auth.users` and `auth.uid()`.
- **No signed-in screen has been rendered or clicked** (all admin and student screens, including charts and the voting flow). Only public pages and redirects were checked in a browser.
- **No real AI provider call** was made; the provider is mocked.
- **bootstrap-admin.mjs has never been run.**
- No screen-reader, keyboard-only or mobile-device testing on signed-in screens. Axe found nothing on public pages, which covers only part of accessibility.

## Product gaps
- No admin UI for creating admins or granting roles (use SQL or the bootstrap script).
- Admins appear as short IDs in the audit log; names are visible only to super admins in other screens.
- No email notifications (the env names exist; no integration).
- Runoffs are recorded, not run; there is no second-round ballot.
- Recalculating results clears recorded tie decisions (kept in the audit log only).
- No retention or anonymisation job beyond clearing admin AI prompt text; no student export/deletion tool.
- Settings only edit the school name; logo, theme and school branding are fixed in code.
- No e2e browser test suite; PDF report uses Latin-1 fonts (other scripts print as "?").

## Security and privacy
- Ballot privacy is a practical secret-ballot design, **not** cryptographically verifiable and **not independently audited**. A person with database owner access plus logs could attempt correlation.
- Rate limiting is in memory per server instance. Behind several instances or serverless, limits are weaker; the `UPSTASH_*` variables in `.env.example` are not wired to anything.
- AI refusal filters are English-only heuristics layered on a system prompt; they reduce, not eliminate, the chance of an inappropriate answer.
- CSRF protection is an Origin/Referer check (fail closed), not tokens.
- Recording of the security review: this was a self-review by the author plus automated checks. It found and fixed one real exposure (an internal function executable by signed-in users, migration 0011). It is not a substitute for an independent review.

## Performance
- Not load-tested. Local measurement only: public pages ~460 KB uncompressed JavaScript, ~11 KB CSS; no network throttling.
