# School Election Pro — Security Model

Status: design. Controls below are planned; none are verified until the corresponding tests are executed and recorded in PROJECT_PROGRESS.md.

## 1. Actors

| Actor | Authenticates with | Can do |
|---|---|---|
| Visitor | nothing | Read public pages, published results, public announcements |
| Student | Student ID + password (Supabase Auth, staff-created) | View own eligible positions, vote once per position, see own completion status, use help assistant |
| Admin staff | Email + password + MFA (Supabase Auth) | Actions allowed by role |
| Server (service role) | Secret key in server env | Narrow, audited operations (create student auth user, publish results) |
| AI provider | API key in server env | Receives allow-listed aggregate/public text only |

## 2. Admin roles and permissions

| Permission | super_admin | election_admin | student_manager | credential_manager | results_manager | auditor |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Manage admins/roles/settings | ✓ | | | | | |
| Positions, houses, candidates, elections | ✓ | ✓ | | | | |
| Students (create, import, edit, eligibility) | ✓ | | ✓ | | | |
| Reset student credentials | ✓ | | | ✓ | | |
| Tally, publish/hide results, reports | ✓ | | | | ✓ | |
| Read audit logs | ✓ | | | | | ✓ |
| Read individual ballot choices | **nobody** | | | | | |

The last row is structural: no role, policy or API can read `ballot_selections` rows.

## 3. Authentication and sessions

- Passwords are handled only by Supabase Auth (maintained hashing). The app never stores or logs a password.
- Public sign-up disabled. Students and admins exist only if staff or the bootstrap script created them.
- Student login: `POST /api/auth/student/login` maps Student ID to the internal identity server-side, applies rate limits per IP and per Student ID, returns a generic error on failure (no account enumeration), and checks `account_status = 'active'`.
- Admin login: separate route and page, MFA (TOTP) required for all admin roles; role loaded server-side from `admin_roles`, never from a client claim.
- Session cookies: HttpOnly, Secure, SameSite=Lax, short access-token lifetime with refresh, idle timeout configurable, logout invalidates the session.
- Kind separation: tokens carry `app_metadata.kind`. Middleware and every handler verify the kind matches the area.
- Password resets: a credential_manager triggers a reset that generates a one-time temporary password, shown once, with forced change at next login. The action is written to `admin_activity_logs` without the password.

## 4. Authorization

Three layers, all required:
1. Middleware: coarse area guard (`/admin`, `/student`).
2. Route handler: `requireAdmin(role)` / `requireStudent()` helpers, school scope check, Zod validation.
3. Database: RLS policies keyed on `auth.uid()` and school; privileged functions check inside SQL.

## 5. Ballot secrecy and integrity

Threats and mitigations:

| Threat | Mitigation |
|---|---|
| Double voting | Single-use `voting_authorizations` row locked `FOR UPDATE` and consumed in the same transaction as the ballot; unique constraints as backstop |
| Voting outside window or when ineligible | Checked inside `cast_vote` against `now()`, election status, eligibility, class/section rules |
| Voting for invalid candidate | `cast_vote` verifies candidate is approved, belongs to that election and position |
| Admin reads who voted for whom | No table links identity to choice; no grants or policies on ballot tables; no API selects them; tests assert this |
| Timing correlation | Ballot time stored as hour bucket; authorization consumption stored as date; ballot IDs random |
| Vote tampering by modification | No UPDATE/DELETE privilege on ballot tables for any app role; modification endpoint does not exist |
| Count manipulation | Tally derived from `ballot_selections` only; AI and UI cannot write results; results publication is an audited admin action |
| Replay/CSRF on vote | Origin check, SameSite cookies, identity taken from session not request body, rate limiting |

Known limits, to be stated in the UI help page and README rather than hidden:
- Not end-to-end verifiable; no cryptographic anonymity is claimed.
- A person with database owner access plus infrastructure logs may attempt correlation. Mitigate operationally: restrict DB owner access, disable statement logging in production, keep a two-person rule for owner credentials.
- An independent security review is recommended before real use.

## 6. Input handling

- Every request body, query and path param validated by Zod; unknown keys stripped.
- Database access uses the Supabase client or parameterised SQL only.
- Output encoding by React; no `dangerouslySetInnerHTML` for user text. Candidate manifesto is plain text with line breaks.
- CSV import: size cap, row cap, header allow-list, per-row error report, formula-prefix neutralisation on export (`=`, `+`, `-`, `@`).
- Security headers via middleware: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, frame-ancestors none, HSTS in production.
- CORS: same-origin only.

## 4. Uploads

Candidate photos, house logos, position icons, election banners:
- Server-side checks of declared type and magic bytes; allow-list PNG, JPEG, WebP; SVG rejected.
- Size caps (for example 2 MB photos), re-encoded server-side to strip metadata (EXIF location is sensitive for minors).
- Random filenames; stored in a Supabase Storage bucket with write via server only and read policies limited to approved candidates' assets or authenticated users of that school.

## 5. Rate limiting

Per-IP and per-identity limits on student login, admin login, password reset, vote, CSV import, AI endpoints, and public search. Limits configurable in env.

## 6. Audit logging

- `election_audit_logs`: status changes, candidate approvals, publication, tally runs.
- `admin_activity_logs`: who did what, to which entity, when, from which IP hash.
- Logs are append-only (DB triggers), contain no passwords, tokens or ballot data.
- Student votes are logged only as "authorization consumed" counts, never with choices.

## 7. Secrets

`.env.example` lists names only. Real values live in host secret storage. `SUPABASE_SERVICE_ROLE_KEY` and `AI_API_KEY` are server-only (no `NEXT_PUBLIC_` prefix). `.env*` is gitignored. A pre-commit check scans for key patterns (Phase 10).

## 8. Privacy of student data (minors)

Collect only name, student code, class, section, house. No photos of students except candidate photos supplied with consent. Retention and deletion policy to be set by the school; archived elections can have candidate data purged. Guardian/legal review is required before production use.

## 9. AI safety controls

- No database client in `lib/ai`; inputs are produced by allow-list builders.
- Student assistant refuses to recommend or compare candidates by preference; refusals are logged.
- AI text is never inserted into results, counts or eligibility.
- Prompt-injection posture: candidate text and user questions are passed as data in clearly delimited fields; AI responses are rendered as plain text.

## 10. Backup and recovery

Supabase automated backups plus a scheduled logical dump stored encrypted off-platform; restore drill documented in `docs/RECOVERY.md` (Phase 10). Backups contain ballot tables, so access to them is treated like database-owner access.
