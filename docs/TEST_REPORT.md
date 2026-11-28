# Test report

Every number below comes from a run in this project's work session (final run after the last code change). Nothing here was run against a real Supabase project or a deployed site.

## Automated
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest (19 files) | **178 passed, 0 failed** |
| `npm audit` | 0 vulnerabilities |
| `npm run check:secrets` | no secret patterns |
| `next build` | succeeds |

Vitest covers: identity/session/proxy/CSRF/rate limiting, auth routes, CSV import, schemas, image upload validation, admin route role gating, vote routes and ballot-sheet field whitelist, election management and cron secret handling, results grouping/CSV/PDF and tie routes, AI guard/allow-list/provider/routes, audit and settings routes, and static security rules (every API route is guarded; service-role key confined to one file; no client import of server modules; no unsafe HTML).

## SQL (PostgreSQL 16, stub of Supabase roles; fresh database per suite)
| Suite | Result |
|---|---|
| `schema_privacy.sql` | 11/11 |
| `voting_tests.sql` | 51/51 |
| `vote_rules.sql` | 18/18 |
| `election_ops.sql` | 15/15 |
| `results_ties.sql` | 22/22 |
| `ai_log.sql` | 9/9 |
| `concurrency.sh` | 20 simultaneous votes by one student: 1 accepted, 19 rejected as already voted, 1 ballot, 1 selection |

Result-calculation fixtures: `results_ties.sql` casts real votes through `cast_vote` and checks winners, ties, `tie_all_win`, draws and publication rules. It uses small fixtures (a handful of voters), not a large simulated election.

## Browser and HTTP (production build served locally)
- Axe (WCAG 2 A/AA, 2.1 AA and best-practice rules) on 10 public pages × light/dark × 360/1280 px: **0 findings, no horizontal overflow** in 40 page-views. Public pages show "not connected" states because there is no Supabase.
- Signed-out probes: all admin pages redirect to `/admin/login`, student pages to `/login`; every admin/student API returns 401; cron returns 503 without a secret; cross-origin POST/PATCH returns 403; CSP, X-Frame-Options and nosniff headers present.
- Local weight: ~460 KB JS (uncompressed), 11 KB CSS on public pages. No throttling or load test.

## Defects the tests found (all fixed)
- Internal function `issue_voting_authorizations` was executable by any signed-in user (migration 0011).
- Retention function `purge_ai_interactions` was executable by any signed-in user (fixed in 0010 before release).
- Earlier phases: see `PROJECT_PROGRESS.md`.

## Not tested
See `KNOWN_LIMITATIONS.md`: real Supabase behaviour, any signed-in screen in a browser, real AI provider, bootstrap script, screen readers and keyboard use on signed-in screens, load, and independent security review.

## Reproducing
`npm test`; `npm run typecheck`; for SQL, apply migrations 0001–0004 and 0006–0011 to a scratch PostgreSQL after a stub of `anon`/`authenticated`/`service_role`, `auth.users` and `auth.uid()`, then run each file in `database/tests/` (the stub is not committed; keep it with your test setup).
