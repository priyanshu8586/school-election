# School Election Pro — Implementation Roadmap

Each phase ends with: files listed, relevant tests run (or marked not run), remaining tasks, and an update to `PROJECT_PROGRESS.md`.

| Phase | Scope | Exit criteria |
|---|---|---|
| 1 | Architecture, DB plan, security model, roadmap | Documents reviewed by owner |
| 2 | Migrations 0001–0005: schema, triggers, voting functions, RLS | SQL applies cleanly on a Supabase/Postgres instance; SQL tests for constraints, duplicate vote, ballot-table access pass |
| 3 | Next.js scaffold, design tokens, light/dark themes, public website pages | Pages render at 360 px and 1280 px; keyboard and contrast checks |
| 4 | Student auth, admin auth + MFA, middleware, role helpers | Tests: wrong kind of session rejected, unauthorised admin access blocked, enumeration-safe errors |
| 5 | Houses, positions, candidates CRUD with conditional House field, uploads, student CSV import | House dropdown from DB; House Captain requires house; deletes blocked after start |
| 6 | Student voting UI and `/api/student/vote` | Duplicate-vote, window, eligibility tests pass |
| 7 | Admin dashboard, election management, announcements | Charts from real aggregates; status transitions server-enforced |
| 8 | Tally, tie rules, publication, CSV and PDF reports | Result calculations verified against fixture ballots |
| 9 | AI assistants and insights with allow-list context | Tests: no student data or ballot data in prompts; candidate-recommendation refusal |
| 10 | Full test run, a11y/perf pass, security review, deployment and recovery docs | Test report with real results; known-limitations list |

## Dependencies on the owner

- A Supabase project (URL, anon key, service-role key) entered in host env vars.
- An AI provider key and base URL (optional until Phase 9).
- Optional email provider for notifications; the code will ship with the integration interface and a "not configured" state.
- Decisions: tie-handling default, result publication policy, data retention period.
