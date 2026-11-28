# Deployment guide

Status: written from the code, **never executed against a real Supabase project or host**. Follow it in a staging project first and fix anything that differs.

## 1. What you need
- A Supabase project (URL, anon key, service-role key). Plan limits and backups depend on your Supabase plan.
- A Node host for the Next.js app (Vercel or any Node 20+ host). The app needs HTTPS.
- Optional: an OpenAI-compatible AI endpoint; a scheduler for the cron call; a shared rate-limit store (see limitations).

## 2. Supabase setup
1. Authentication: **disable public sign-ups**; enable **TOTP MFA**. Do not enable email confirmation flows for students (they use synthetic `.invalid` addresses).
2. Apply migrations in order with the SQL editor or CLI:
   `0001` → `0002` → `0003` → `0004` → `0006` → `0007` → `0008` → `0009` → `0010` → `0011`.
   `0005_seed_sample.sql` is development sample data only; skip it in production and insert your own `schools` row whose `slug` equals `DEFAULT_SCHOOL_SLUG`.
3. Confirm `0007` created the `election-assets` Storage bucket (it was skipped on plain PostgreSQL in testing, so check it).
4. Run `database/tests/schema_privacy.sql` in the SQL editor on the staging project; every row must read PASS. Treat any FAIL as a release blocker.
5. Restrict database owner access (two-person rule) and **turn off statement logging in production**; query logs are the most plausible way to correlate a voter with a ballot (see `SECURITY_MODEL.md`).

## 3. Environment variables (host secret storage, never in git)
| Name | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public by design |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only. Used for student creation, password reset, uploads, cron |
| `APP_BASE_URL` | Exact public origin, e.g. `https://vote.school.edu`. Required in production: all POSTs are refused without a matching origin |
| `DEFAULT_SCHOOL_SLUG`, `STUDENT_IDENTITY_DOMAIN` | Must match your school row and student accounts |
| `CRON_SECRET` | 16+ random characters. Without it the cron endpoint is disabled |
| `AI_BASE_URL` (https), `AI_API_KEY`, `AI_MODEL` | Optional. All three or the assistants stay off |

## 4. First admin
On a trusted machine: `node --env-file=.env.local scripts/bootstrap-admin.mjs "Full Name" admin@school.edu`. The password is printed once if you did not set `BOOTSTRAP_ADMIN_PASSWORD`. Sign in at `/admin/login` and enrol an authenticator app. Then create other admins and grant roles (role management UI is not built; see limitations).

## 5. Scheduler
Call `GET /api/cron/close-elections` every 5 minutes with `Authorization: Bearer $CRON_SECRET` (Vercel Cron works). It closes elections past their end time and clears admin AI prompt text older than 90 days. Voting is refused by the database after the end time even if the job never runs.

## 6. Pre-launch checklist
- [ ] `npm run typecheck`, `npm test`, `npm run check:secrets`, `npm audit` all clean on the commit you deploy
- [ ] All SQL suites in `database/tests/` pass on a copy of the production schema (see `TEST_REPORT.md` for how)
- [ ] A full rehearsal on staging: create students, import CSV, create positions/houses/candidates, open voting, vote as two students, close, calculate, settle a tie, publish, unpublish
- [ ] Open voting rehearsal checked on a phone at 360 px, in light and dark, with a keyboard, and with a screen reader (never done by the author)
- [ ] Rate limits moved to a shared store if you run more than one instance
- [ ] Guardian/legal review for minors' data; retention periods decided
- [ ] An independent security review if the election matters beyond the school council
- [ ] `RECOVERY.md` read by whoever is on call

## 7. Rollback
Application: redeploy the previous build. Database: migrations are forward-only; there are no down scripts. Take a backup (see `RECOVERY.md`) before applying any new migration.
