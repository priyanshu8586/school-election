# Project Progress

## Phase 1 — Architecture (done)
docs/ARCHITECTURE.md, DATABASE_PLAN.md, SECURITY_MODEL.md, ROADMAP.md

## Phase 2 — Database and security model (done, verified on plain PostgreSQL 16)
Created: database/migrations/0001_core_schema.sql, 0002_integrity_triggers.sql, 0003_voting_functions.sql, 0004_rls_policies.sql, 0005_seed_sample.sql, database/tests/voting_tests.sql
Scaffold: README.md, package.json (no dependencies yet), .env.example, .gitignore

### Tests actually run
38 SQL behavioural tests: 38 passed, 0 failed (scratch PostgreSQL 16 with stubbed Supabase `auth` schema and roles).
Covered: house required for House Captain, duplicate house names, candidate limits, status transitions, candidate/election locks after voting opens, duplicate vote blocked, wrong-position candidate blocked, no voting after close, ballot tables unreadable by student/admin/results manager/visitor, ballots immutable, no identity columns on ballots, hour-bucketed ballot time, tally and winner, unresolved tie blocks publication, unpublished results hidden.
Seed file 0005 applied cleanly.

### Not verified
- Not run on a real Supabase project (real `auth` schema, PostgREST, service-role behaviour).
- No concurrency test for simultaneous double-submit (row lock is in place but untested under parallel load).
- No application code, so no API/UI/e2e/responsive tests exist yet.
- Ballot privacy is a practical design, not audited or cryptographic (see SECURITY_MODEL.md).

### Known gaps to address in later phases
- Admin creation of election results uses finalize_results; seeded_draw/runoff tie rules need app-level flow in Phase 8.
- Election `registration_open` has no extra behaviour yet.

## Phase 3 — Design system and public website (done, verified in a real browser)
Created: next.config.ts (security headers + CSP), tsconfig.json, app/layout.tsx, app/globals.css (tokens, light/dark, ballot-slip card), app/(public)/ pages: home, about, elections, positions, candidates, candidates/[id], schedule, guidelines, results, login, help; components/shared (header, footer, theme toggle, mobile menu), components/public (candidate card, empty/not-connected states), lib/database/public.ts (anon-key, RLS-governed reads; no fake data), lib/security/uuid.ts, tests/uuid.test.ts.
Modified: package.json (dependencies), README.md.

### Tests actually run
- `tsc --noEmit` and `next build`: pass (12 routes).
- Vitest: uuid validation tests pass.
- Playwright (Chromium) on 10 public pages at 360px and 1280px, light and dark: no horizontal overflow, no console errors; theme toggle and mobile menu work; CSP and nosniff headers present.
- Found and fixed during checks: header wrapping, and inner-page content touching screen edge on phones.

### Not verified
- Pages show "not connected" states because no Supabase project is configured, so candidate cards, results and announcements have not been rendered with real data.
- No automated e2e test files committed yet (checks were run by an ad-hoc script).
- Contrast was checked by eye only, not with a tool; keyboard navigation not formally tested.
- Student login form is intentionally disabled until Phase 4.

## Phase 4 — Authentication and authorization (code complete; NOT yet run against real Supabase Auth)
Created: proxy.ts (CSRF origin check, session refresh, area guards), lib/auth/{identity,session}.ts, lib/database/server.ts (HttpOnly session cookies), lib/security/{origin,rate-limit}.ts, lib/api/response.ts, API routes under app/api/auth/ (student login, student change-password, admin login, admin MFA enrol/verify, logout), pages (student login, student portal, forced password change, admin login, admin MFA, admin landing), components/shared (AuthForm, AppHeader, LogoutButton, postJson), database/migrations/0006_password_change.sql, scripts/bootstrap-admin.mjs, vitest config and tests/.
Modified: app/(public)/login/page.tsx (now functional), .env.example, README.md, database/tests/voting_tests.sql.

### Tests actually run
- Vitest: 49 passed, 0 failed. Covers identity mapping, kind/role logic, origin (CSRF) check, rate limiter, the real proxy (anonymous, wrong-kind and cross-site requests blocked), the login routes (generic identical error for wrong password / wrong account type / inactive account, rate limit, MFA routing) and role/MFA enforcement, all against a mocked Supabase client.
- SQL: 41 passed, 0 failed (adds complete_password_change checks).
- Built app probed with curl and Chromium: /admin and /student redirect when signed out, /api/admin returns 401, cross-site POST returns 403, bad body 400, unconfigured service 503; login screens show errors, re-enable the button, no overflow at 360/1280px.

### Not verified
- No end-to-end login against a real Supabase project: real sign-in, session cookies, TOTP enrolment/verify (aal2), and the `app_metadata.kind` claim have only been exercised through mocks.
- scripts/bootstrap-admin.mjs is syntax-checked only; it has never run against Supabase.
- Rate limiting is in-memory and per server instance; a shared store (e.g. Upstash) is needed for multi-instance hosting.
- Student accounts cannot be created yet (Phase 5 builds student management and CSV import, which creates auth users with kind=student).
- Password reset by staff (temporary password) is Phase 5.
- No automated test for the MFA enrol UI; admin session idle timeout is not configured.

## Phase 5 — Houses, positions, candidates, students, uploads (code complete; admin screens NOT exercised with real data)
Created: migration 0007 (prepare_password_reset, section-must-match-class trigger, storage bucket), admin API routes (houses, positions, candidates, classes/sections, elections [draft create + list], students, student import, password reset, image upload), lib/api/{admin,crud,db-errors}, lib/validation/schemas.ts, lib/uploads/image.ts (magic-byte check, WebP re-encode, EXIF stripped, 2 MB cap), lib/csv/students.ts, lib/students/create.ts, lib/database/service.ts (service role, narrow use), lib/auth/temp-password.ts, admin pages and managers (houses, positions, elections, candidates with conditional House Name dropdown, students with CSV import and row errors), tests for CSV, schemas, upload, admin routes.
Modified: public candidate card and profile now show uploaded photographs; README; db error mapping.

### Tests actually run
- Vitest: 80 passed, 0 failed (includes real image re-encoding with sharp, CSV validation, schemas, role gating on admin routes).
- SQL: 51 passed, 0 failed on PostgreSQL 16 (adds password-reset RPC and section/class checks).
- Production build succeeds; signed-out requests to every /admin page redirect to /admin/login, every /api/admin route returns 401, cross-site POST returns 403, upload without a session returns 401; public pages still have no overflow at 360/1280px.

### Not verified
- The admin screens (houses, positions, elections, candidates, students) have never been rendered or clicked through, because they need a real signed-in admin on a real Supabase project. Their typecheck and build pass; behaviour is covered only by API/unit/SQL tests.
- Student creation, CSV import rollback, password reset and image upload to Storage have not run against real Supabase Auth/Storage (service-role calls are untested).
- Storage bucket creation in 0007 is skipped on plain PostgreSQL, so it has not executed.
- Elections: only draft creation and list exist; scheduling, editing, status transitions and publishing are Phase 7. An election stays draft (hidden from the public) until then.
- No e2e or mobile-responsiveness test for admin screens; no accessibility audit.

## Phase 6 — Student voting (code complete; voting screens NOT exercised with a real signed-in student)
Created: app/api/student/ballot-sheet and app/api/student/vote routes, lib/voting/{ballot-sheet,selection}.ts, lib/api/vote-errors.ts, app/student/vote/page.tsx, components/voting/VotingFlow.tsx (position overview with progress, candidate cards in random order, house chip, symbol, profile link, single or multi-select by position rules, confirm screen, success, completion state), voting styles, database/tests/vote_rules.sql, database/tests/concurrency.sh, tests for selection, vote routes and ballot-sheet loader.
Modified: app/student/page.tsx (link to voting), tests/helpers.ts (rpc support).

### Design points
- Student identity for a vote comes only from the session; a forged studentId in the body is stripped. cast_vote() reads auth.uid() itself.
- The vote response is only {status:"recorded"}: no receipt, no choice echoed, and the UI discards the selection after success.
- The ballot sheet whitelists the fields a student can receive and cannot read ballot tables; students with a temporary password must change it before voting.

### Tests actually run
- Vitest: 107 passed, 0 failed.
- SQL: voting_tests 51/51 and vote_rules 18/18 on PostgreSQL 16 (ineligible flag, suspended account, student added after opening, class-restricted position, selection limits, duplicate/empty/null/pending/unknown candidates, failed attempts do not consume the authorization, no voting before start or after end even when status is still voting_open).
- Concurrency: 20 simultaneous cast_vote calls from one student gave exactly 1 success, 19 already_voted, 1 ballot, 1 selection.
- Built app: signed-out /student/vote redirects to /login, /api/student/* returns 401, cross-site or Origin-less POST returns 403; public pages still have no overflow at 360/1280px.
- Found and fixed: the ballot-sheet loader passed through whatever columns a query returned; it now whitelists fields.

### Not verified
- The voting screens have never been rendered or clicked through as a real student (needs Supabase Auth, an open election and approved candidates). Typecheck and build pass.
- Concurrency was tested on one PostgreSQL instance with psql sessions, not through the HTTP API or Supabase's connection pooler.
- No end-to-end, mobile-responsiveness or accessibility test for the voting screens; the focus handling and keyboard flow have not been tried with a screen reader.
- Opening an election (and issuing authorizations) has no admin UI yet: Phase 7.

## Phase 7 — Dashboard, election management, announcements (code complete; screens NOT exercised with a real signed-in admin)
Created: database/migrations/0008_dashboard_election_ops.sql (dashboard_stats, replace_election_positions, close_expired_elections), database/tests/election_ops.sql, API routes app/api/admin/{dashboard,announcements,announcements/[id],elections/[id],elections/[id]/transition}, app/api/cron/close-elections, lib/api/routes/announcements.ts, components/admin/{DashboardView,ElectionDetail,AnnouncementsManager}.tsx, app/admin/elections/[id]/page.tsx, app/admin/announcements/page.tsx, tests/phase7.test.ts.
Modified: lib/validation/schemas.ts, lib/api/{db-errors,crud}.ts, app/admin/{page,layout}.tsx (dashboard, Announcements nav), components/admin/ElectionsManager.tsx (links to detail), app/student/page.tsx (students-only announcements), app/globals.css, .env.example (CRON_SECRET), package.json (recharts).

### Design points
- Dashboard returns aggregates only (counts, turnout by class/section/position, ballots per hour rounded to the hour). Open elections show no candidate tallies. Every chart has a "Show table" alternative.
- Status changes go only through transition_election(); the UI buttons mirror the allowed transitions but the database is the authority.
- The cron endpoint is disabled unless CRON_SECRET is set (16+ chars) and compares it in constant time. Voting is already refused after end_at by the database; the job only updates status.
- Chart colour is the single brand colour (one hue, tokens for light and dark). Contrast checked: 10.4:1 light, 7.8:1 dark against the card surface. The skill's categorical validator reports a lightness-band FAIL for a lone brand colour; it is meant for multi-hue sets, so I did not treat it as applicable, and no multi-series chart exists yet.

### Tests actually run
- tsc --noEmit clean. Vitest: 15 files, 126 passed, 0 failed.
- SQL on fresh PostgreSQL 16 databases: voting_tests 51/51, vote_rules 18/18, election_ops 15/15; concurrency: 20 parallel votes gave 1 success, 19 already_voted, 1 ballot.
- next build succeeds. Production server probes: signed-out /admin, /admin/announcements and /admin/elections/<id> redirect to /admin/login; /student redirects to /login; new admin APIs return 401; cron returns 503 with no secret; same-origin unauthenticated transition POST 401, cross-origin 403.

### Not verified
- No admin screen (dashboard charts, election detail, announcements) has been rendered or clicked through; it needs a real Supabase project and a signed-in admin. Charts were not looked at in a browser, in either theme.
- Real Supabase calls (Auth, MFA, RLS through PostgREST, service role for cron) have not run. Scheduled announcements and expiry rely on the RLS time check and were not tested end to end.
- The cron schedule itself (Vercel Cron) is not configured; see README.
- Results finalisation and publication UI is Phase 8; the stage buttons do not include "Publish results" yet.
- No accessibility audit or screen-reader test.

## Phase 8 — Results, tie rules, publication, reports (code complete; screens NOT exercised with a real signed-in admin)
Created: database/migrations/0009_results_ties.sql (results_overview, resolve_tie, draw_tie), database/tests/results_ties.sql, lib/results/{group,csv,pdf}.ts, API routes app/api/admin/elections/[id]/results/{route,finalize,ties,report}, components/admin/ResultsManager.tsx, app/admin/results/page.tsx, tests/phase8.test.ts.
Modified: lib/api/db-errors.ts, lib/validation/schemas.ts (tieResolution), app/admin/layout.tsx (Results nav), tests/helpers.ts, package.json (pdf-lib).

### Design points
- Tallies come only from tally_position/finalize_results (results_manager); names are joined server-side in results_overview (results_manager and auditor). Nothing is visible before voting closes.
- A tie never settles itself unless the position's rule is tie_all_win. manual_review and runoff need a recorded decision with a reason; seeded_draw uses a database random draw (gen_random_uuid ordering). Every decision is written to election_audit_logs. Publishing stays blocked while any tie is open (already enforced in transition_election).
- Decisions are refused once results are published (unpublish first). Recalculating results clears recorded tie decisions; they remain in the audit log.
- "Runoff" is recorded, not run: the system does not hold a second vote.
- CSV defuses spreadsheet formulas and has a UTF-8 BOM. PDF uses standard Latin-1 fonts, so non-Latin names print as "?" (known limit).
- Reports contain candidate totals only; no voter information exists in them.

### Tests actually run
- tsc clean; Vitest 16 files, 137 passed, 0 failed.
- SQL on fresh PostgreSQL 16 databases: voting_tests 51/51, vote_rules 18/18, election_ops 15/15, results_ties 22/22 (open voting refuses tally, only results_manager finalizes, auditor reads but cannot resolve, ties flagged, tie_all_win, invalid/too many winners, reason required, draw only for draw positions, audit log entries, publish blocked then allowed, no edits after publication, anon sees published rows only); concurrency 1 success / 19 already_voted.
- next build succeeds; signed-out probes: /admin/results redirects to login, results APIs 401, cross-origin POST 403.

### Not verified
- The results screen, CSV and PDF download through a browser, and the tie forms were never used by a real signed-in admin on real Supabase. The PDF was checked only as valid bytes (starts with %PDF), not opened in a viewer.
- Public results page was not re-checked visually with real published data.
- Real Supabase RLS/PostgREST behavior for the new functions has not run.
- No accessibility audit.

## Phase 9 — AI assistants (code complete; NEVER called a real AI provider)
Created: database/migrations/0010_ai_log.sql (log_ai_interaction, purge_ai_interactions), database/tests/ai_log.sql, lib/ai/{provider,guard,context,prompts,run}.ts, app/api/student/assistant/route.ts, app/api/admin/ai/route.ts, app/student/help/page.tsx, components/voting/HelpAssistant.tsx, app/admin/assistant/page.tsx, components/admin/AssistantTools.tsx, tests/phase9.test.ts.
Modified: app/api/cron/close-elections/route.ts (also purges old admin prompt text), app/admin/layout.tsx, app/student/page.tsx (help link), .env.example, tests/helpers.ts, tests/phase7.test.ts.

### What it does
- Student help: process, schedule and position questions only. Admin: draft an announcement; summarise turnout from counts.
- The model receives only an allow-list of facts (election name, status, dates, rules, positions; turnout counts). It gets no student names or IDs, no emails, no candidate text, no vote counts or results. It has no database client. AI output is shown as plain-text drafts and is never written to votes, results or eligibility.
- Candidate-preference questions ("who should I vote for", "who will win", "best candidate", "compare candidates") are refused before any provider call and logged as refused. A second filter replaces recommendation-style model output with the refusal.
- Every call is logged through log_ai_interaction (actor and school come from the session). Student message text is never stored; admin prompt text is stored and cleared after 90 days by the cron job. Rate limits: 8/min and 60/day per student, 10/min per admin.
- The key stays server-side; the base URL must be https (http only for localhost). Provider errors never forward the upstream body.

### Honest limits
- Both filters are heuristics over common English phrasings. A rephrased or non-English question can reach the model; the system prompt is the other layer, and that is probabilistic, not a guarantee. A real student could still coax unhelpful or wrong text from a model.
- Single-turn only (no chat history), which limits injection surface but also context.
- Admin text typed into the topic box is sent to the provider and stored 90 days; do not type personal data there.
- In-memory rate limits are per server instance.

### Tests actually run
- tsc clean; Vitest 17 files, 165 passed, 0 failed (guard accepts/refuses lists, allow-list contents, provider config, student and admin route gating, no provider call on refusal, key only in header, no student data in prompts, upstream error not leaked, rate limit).
- SQL on fresh PostgreSQL 16: voting_tests 51/51, vote_rules 18/18, election_ops 15/15, results_ties 22/22, ai_log 9/9; concurrency 1 success / 19 already_voted. The ai_log tests found and fixed a real gap (purge function was executable by any signed-in user).
- next build succeeds; signed-out probes: /admin/assistant and /student/help redirect to login, AI APIs 401, cross-origin POST 403.

### Not verified
- No real AI provider call was made: the provider is mocked in tests, so request format against an actual endpoint, model behaviour and refusal quality are untested.
- Screens were never used by a signed-in student or admin; real Supabase calls (including the log function under real RLS) have not run.
- No accessibility audit of the new screens.

## Phase 10 — Hardening, review, docs (done; the project is NOT production-verified)
Created: database/migrations/0011_function_privileges.sql, database/tests/schema_privacy.sql, scripts/check-secrets.mjs, tests/{security-static,phase10}.test.ts, app/api/admin/{audit,settings}/route.ts, app/admin/{audit,settings}/page.tsx, components/admin/{AuditLog,SettingsForm}.tsx, docs/{DEPLOYMENT,RECOVERY,KNOWN_LIMITATIONS,TEST_REPORT}.md.
Modified: app/admin/layout.tsx (Audit log, Settings nav), package.json (check:secrets replaces an unused test:e2e script), README.md.

### Findings from the security review
- Real bug fixed: issue_voting_authorizations() was callable by any signed-in user (Supabase grants execute on new functions by default; earlier revokes covered only public/anon). Migration 0011 revokes it, revokes trigger functions, and makes future functions start closed.
- The secret scan briefly matched session tooling files under .claude/ in the project directory; they are not project files and are excluded.
- Self-review only; not an independent audit.

### Final test results (see docs/TEST_REPORT.md)
tsc clean; Vitest 178/178; SQL 11+51+18+15+22+9 all pass; concurrency 1 success / 19 rejected; npm audit 0; secret scan clean; build OK; axe 0 findings over 40 public page-views; signed-out probes as expected.

### Not verified (full list in docs/KNOWN_LIMITATIONS.md)
Real Supabase, every signed-in screen in a browser, real AI provider, bootstrap script, screen readers, load, independent review.

### Remaining work before real use
Rehearse on a real staging Supabase project; exercise every admin and student screen; add a role-management screen; wire a shared rate-limit store; decide retention policy; legal/guardian review; independent security review.
