# School Election Pro — Architecture

Status: Phase 1 (design). Nothing in this document has been implemented or tested yet.

## 1. Assumptions

- One school at launch, but every domain table carries `school_id` so multi-school is a data change, not a rewrite.
- Students are minors. Data collection is minimised (name, student ID, class, section, house). Guardian/legal review is needed before real production use.
- Students never self-register. Accounts are created or imported by authorised school staff.
- Stack is fixed by the brief: Next.js (App Router) + TypeScript + Supabase (PostgreSQL, Auth, Storage).
- Development may happen on a phone or in a browser. The project therefore needs no Docker and no local database: a hosted Supabase project plus a browser-based dev environment (e.g. GitHub Codespaces) is the supported path. Termux can run Node but is not a reliable target for the full stack.

## 2. Technology choices

| Concern | Choice | Reason |
|---|---|---|
| Framework | Next.js App Router, TypeScript strict | Server components, route handlers and middleware in one codebase |
| Database | Supabase PostgreSQL | Requested; gives RLS, transactions, SQL functions |
| Auth | Supabase Auth (email+password, MFA for admins) | Maintained auth, no home-grown password code |
| Validation | Zod, shared by client and server | One schema per request/response |
| Styling | CSS variables for design tokens + Tailwind utilities | Tokens drive light/dark themes |
| Charts | Recharts | Accessible, themeable |
| PDF | pdf-lib (server) | No headless browser needed |
| Rate limiting | Upstash Redis (`@upstash/ratelimit`), in-memory fallback in dev | Works on serverless |
| AI | Provider-agnostic client over an OpenAI-compatible chat API | Base URL, model and key come from env |
| Tests | Vitest (unit/API), Playwright (e2e + responsive), SQL tests for constraints/RLS | Matches section 19 of the brief |

Student login with "Student ID + password": Supabase Auth needs an email-shaped identifier, so each student gets an internal synthetic identity (`<student_id>@students.<school_slug>.invalid`). Students type only their Student ID. Open sign-up is disabled in Supabase, so only staff-created accounts exist.

## 3. Layers and trust boundaries

```
Browser (public / student / admin UI)
   │  HTTPS, cookies (HttpOnly, Secure, SameSite=Lax)
Next.js middleware ── route guards, security headers, CSRF origin check
   │
Route handlers (app/api/**) ── Zod validation → authz check → service
   │
services/ ── business rules, no HTTP types
   │
lib/database ── two clients:
   • user-scoped client (RLS applies)       ← default
   • service-role client (server only)      ← narrow, audited uses
   │
PostgreSQL ── constraints, RLS, SECURITY DEFINER functions (cast_vote, tally)
```

Rules:
1. The browser never receives the service-role key, AI key or auth secrets.
2. Every route handler validates input, then checks role and school scope, then calls a service. Hiding a button is never the control.
3. Election time windows and status transitions are enforced in SQL (`cast_vote` checks `now()` against the election), not only in handlers.
4. The AI layer only receives aggregate numbers and public text through an allow-list builder. It has no database client.

## 4. Route map

Public (`/`): home, about, election info, positions, candidates, candidate profile `/candidates/[id]`, schedule, voting guidelines, results, student login, help center.

Student (`/student/*`, student session required): dashboard, announcements, vote flow (positions → candidates → confirm → success), completion status, AI help assistant.

Admin (`/admin/*`, separate login at `/admin/login`, admin session + role required): dashboard, students, candidates, positions, houses, elections, voting management, results, AI assistant, reports, settings, audit logs.

Admin and student sessions are distinct: different login pages, different Supabase Auth user classes (`app_metadata.kind = 'admin' | 'student'`), and middleware rejects a student token on `/admin/*` and `/api/admin/*`.

## 5. Project structure

```
school-election-pro/
├── app/
│   ├── (public)/            home, about, candidates, positions, results, help…
│   ├── student/
│   ├── admin/
│   └── api/
│       ├── auth/            student login, admin login, logout
│       ├── admin/           students, houses, positions, candidates,
│       │                    elections, results, reports, ai, announcements
│       ├── student/         vote, status, ai
│       └── public/          candidates, positions, published results
├── components/{public,admin,student,voting,shared}/
├── lib/{auth,database,validation,security,ai}/
├── services/                business logic per domain
├── database/
│   ├── migrations/          versioned SQL, applied in order
│   └── tests/               SQL constraint / RLS / privacy tests
├── hooks/  types/  public/  tests/  docs/
├── .env.example  .gitignore  README.md  PROJECT_PROGRESS.md  package.json
```

## 6. Dynamic configuration (no hardcoded business values)

- Positions live in `election_positions` (library per school) and are attached to elections through `election_position_links` semantics described in the database plan. Position behaviour is data: `max_candidates`, `winner_count`, `max_votes_per_voter`, `requires_house`, `eligible_classes`, `tie_rule`, `is_active`.
- `requires_house` on a position is what makes the "House Name" dropdown appear in the candidate form. House Captain and Vice House Captain are not special-cased in code; any custom position can set the flag.
- House dropdown options are fetched from `houses` for the school. The candidate stores `house_id` (foreign key).
- Deleting positions or houses is blocked by database triggers once an election that uses them has left `draft`/`upcoming`.

## 7. Election lifecycle

`draft → upcoming → registration_open → voting_open → voting_closed → results_published → archived`

Transitions are validated by a SQL function (`transition_election`) that allows only forward steps, plus `results_published → voting_closed` for un-publishing. Admin "start" and "close" actions only change status when the scheduled window permits; `cast_vote` independently rejects ballots outside `[start_at, end_at]` or when status is not `voting_open`.

## 8. Voting flow (summary; details in SECURITY_MODEL.md)

1. Student session → `GET /api/student/ballot-sheet` returns eligible positions, candidate cards, and per-position completion flags. No choices are returned, ever.
2. Student picks a candidate and confirms → `POST /api/student/vote` `{ electionId, positionId, candidateIds[] }`.
3. Handler validates, rate-limits, then calls SQL `cast_vote(...)` with the student's identity taken from the session, not the body.
4. `cast_vote` runs one transaction: lock the student's authorization row, verify window/eligibility/candidate validity, mark the authorization consumed, insert an anonymous ballot and its selections with no student reference.
5. Response is `{ status: "recorded" }`. No receipt linking the student to a choice is created.

## 9. Results

`tally_position(election_id, position_id)` reads only `ballot_selections`, applies the position's `winner_count` and `tie_rule`, and returns counts. Results are written to `election_results` by an admin action and are visible publicly only when the election is `results_published` and `results_visible = true`. AI code has no path to these functions except the aggregate summaries the report builder passes in.

Tie rules (configurable per position): `manual_review` (default, flags the position, no winner auto-assigned), `runoff`, `tie_all_win` (when winner slots allow), `seeded_draw` (admin-triggered, logged, uses a recorded random seed).

## 10. AI integration boundary

- `lib/ai/provider.ts`: one function `complete({system, messages})` calling `AI_BASE_URL` with `AI_API_KEY` and `AI_MODEL` from env. Works with any OpenAI-compatible endpoint.
- `lib/ai/context.ts`: builds prompts from an allow-list: election schedule, public position/candidate text, and aggregate counts. No student names, IDs, or ballot data.
- Student assistant system prompt forbids recommending candidates; a server-side filter also refuses candidate-preference questions and logs them.
- Every call is recorded in `ai_interactions` (role, feature, prompt hash, token counts; message text only for admin features, with retention limit).
- AI output is draft text. It cannot write to vote, result or eligibility tables.

## 11. Design identity

Tokens (initial): primary `#243B80`, secondary `#6554D9`, accent `#16B8A6`, background `#F5F7FC`, surface `#FFFFFF`, text `#17233D`, border `#E2E8F0`. Dark theme tokens are derived and contrast-checked in Phase 3. Signature motif: a "ballot-slip" card shape (notched top edge, stamped position badge) used for candidate cards, position tiles and the confirmation screen, so the product is recognisable without a generic template look. Reduced-motion and visible focus states are mandatory.

## 12. Multi-school readiness

`school_id` on every table; RLS policies compare it to the caller's school claim; unique constraints are scoped per school (for example house names). Launch seeds exactly one `schools` row.

## 13. Deployment target

Vercel (or any Node host) + Supabase project. Secrets in host env vars. Migrations applied with the Supabase CLI or SQL editor in order. Backup and recovery procedure documented in Phase 10.
