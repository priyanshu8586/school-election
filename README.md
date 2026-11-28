# School Election Pro

A secure, responsive school election management and online voting platform: public election website, student voting portal, and a separate admin panel, backed by PostgreSQL (Supabase).

**Current status: all 10 phases are written and pass the automated checks listed in `docs/TEST_REPORT.md`. The system has never run against a real Supabase project, no signed-in screen has been used in a browser, and it has had no independent security review. It is not ready for a real election until the staging rehearsal in `docs/DEPLOYMENT.md` is done.** See `PROJECT_PROGRESS.md` for what has and has not been verified.

## Documents

- `docs/ARCHITECTURE.md` — stack, layers, routes, structure
- `docs/DATABASE_PLAN.md` — relationships, constraints, ballot-privacy design
- `docs/SECURITY_MODEL.md` — roles, threats, controls, limitations
- `docs/ROADMAP.md` — phases and exit criteria
- `docs/DEPLOYMENT.md` — setup, environment, scheduler, pre-launch checklist
- `docs/RECOVERY.md` — backups and incident scenarios (not yet rehearsed)
- `docs/TEST_REPORT.md` — real test results and what was not tested
- `docs/KNOWN_LIMITATIONS.md` — gaps and unverified areas

## Setup (see docs/DEPLOYMENT.md for the full guide)

1. Create a Supabase project. In Authentication settings, **disable public sign-ups** and enable **TOTP multi-factor authentication**.
2. Copy `.env.example` to `.env.local` and fill in your own values (set `APP_BASE_URL` to the site's real origin).
3. Apply `database/migrations/*.sql` in numeric order (through `0011`) (Supabase SQL editor or CLI). `0005_seed_sample.sql` is sample data for development only; for a real school, insert your own `schools` row whose slug matches `DEFAULT_SCHOOL_SLUG`.
4. `npm install`, then create the first admin on a trusted machine:
   `node --env-file=.env.local scripts/bootstrap-admin.mjs "Full Name" admin@school.edu`
5. `npm run dev`, then sign in at `/admin/login` and set up an authenticator app.

Phone or browser-only development: use a browser-based environment such as GitHub Codespaces with a hosted Supabase project; no local Docker or database is needed.

## Ballot privacy — what is and is not claimed

Voter identity and ballot choices are stored in separate tables with no link, written in one transaction, and no application role can read ballot rows. This is a practical secret-ballot design for school use. It is **not** cryptographically verifiable, and it has not been independently audited. Do not use it for high-stakes elections without an independent review.

## Minors' data

Students are minors. Collect only what is needed, and obtain guardian/legal review before production use.

## Closing elections automatically
Voting is refused by the database after an election's end time. To also update the status, set `CRON_SECRET` (16+ random characters) and have a scheduler call `GET /api/cron/close-elections` with `Authorization: Bearer <CRON_SECRET>` every few minutes (for example Vercel Cron). Without the secret the endpoint is disabled. This schedule is not configured for you.
