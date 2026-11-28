# School Election Pro — Database Relationship Plan

Status: design. The SQL in `database/migrations/` implements this plan; it has not yet been run against a PostgreSQL instance.

## 1. Entity relationships

```
schools ─┬─< admins >──< admin_roles (role per admin)
         ├─< classes ─< sections
         ├─< houses
         ├─< students ──(class_id, section_id, house_id)
         ├─< election_positions          (position library, per school)
         ├─< elections ─┬─< election_position_links >── election_positions
         │              ├─< candidates ──(position_id, student_id, house_id)
         │              │       └─< candidate_applications
         │              ├─< voter_eligibility ──(student_id)
         │              ├─< voting_authorizations ──(student_id, position_id)   ← identity side
         │              ├─< anonymous_ballots ─< ballot_selections ──(candidate_id)  ← choice side
         │              ├─< election_results
         │              └─< announcements
         ├─< election_audit_logs
         ├─< admin_activity_logs
         └─< ai_interactions
```

The brief lists 20 tables. One helper table, `election_position_links` (which positions run in which election, with per-election overrides), is added because positions must be reusable across elections. It is a join table, not a deviation from the 20.

## 2. Table summary

| Table | Purpose | Key constraints |
|---|---|---|
| schools | Tenant root | unique slug |
| admins | Staff profile linked to `auth.users` | unique(auth_user_id), school_id FK |
| admin_roles | Role grants (`super_admin`, `election_admin`, `student_manager`, `credential_manager`, `results_manager`, `auditor`) | unique(admin_id, role) |
| classes | Grade levels | unique(school_id, name) |
| sections | Sections within a class | unique(class_id, name) |
| houses | Dynamic houses with logo, color, active flag | unique(school_id, lower(name)); color is `#RRGGBB` check |
| students | Roster and account state | unique(school_id, student_code); FKs to class, section, house; `account_status`, `is_eligible` |
| election_positions | Position library | unique(school_id, lower(name)); `max_candidates`, `winner_count`, `max_votes_per_voter`, `requires_house`, `tie_rule`, `eligible_class_ids`, `is_active` |
| elections | Election definition and status | check `end_at > start_at`; status enum |
| election_position_links | Position in election | unique(election_id, position_id) |
| candidates | Candidate record | unique(election_id, position_id, student_id); `house_id` FK; trigger requires house when position `requires_house` |
| candidate_applications | Application and approval trail | status enum, reviewer FK |
| voter_eligibility | Student is allowed in this election | unique(election_id, student_id) |
| voting_authorizations | One row per (election, position, student): single-use permission | unique(election_id, position_id, student_id); `consumed` flag |
| anonymous_ballots | Ballot header, **no student column** | election_id, position_id, coarse time bucket |
| ballot_selections | Chosen candidate(s) | unique(ballot_id, candidate_id) |
| election_results | Published tallies and winners | unique(election_id, position_id, candidate_id) |
| announcements | Public/student notices | audience enum, publish window |
| election_audit_logs | Election-level events | append-only (triggers block update/delete) |
| admin_activity_logs | Admin actions | append-only |
| ai_interactions | AI usage record | no candidate or ballot references |

## 3. Integrity rules enforced in the database

- Candidate for a position with `requires_house = true` must have `house_id` (trigger `candidates_require_house`). `house_id` is a real foreign key; names are never copied into the candidate row.
- Houses and positions cannot be deleted once referenced by an election past `upcoming` (trigger `block_delete_in_use`). Referenced rows can be deactivated instead.
- Candidates cannot be added, edited or deleted after the election is `voting_open` (trigger `lock_candidates_after_start`), except approval status changes before `voting_open`.
- Candidate count per position cannot exceed `max_candidates`.
- `end_at > start_at`; status transitions go through `transition_election`.
- Audit tables reject UPDATE and DELETE.

## 4. Ballot privacy design

Two sides that must never be joined:

- Identity side: `voter_eligibility`, `voting_authorizations`. Knows *who* voted *in which position*. Does not know the choice. No candidate column, and `consumed_at` is stored as a date only, not a timestamp.
- Choice side: `anonymous_ballots`, `ballot_selections`. Knows *what was chosen*. No student, authorization or session reference. `ballot_id` is a random UUID (v4); the time field is a bucketed hour, not a precise timestamp, to resist timing correlation.

`cast_vote(p_election, p_position, p_candidate_ids)` is a `SECURITY DEFINER` function. It reads the caller's student identity from `auth.uid()` internally, locks and consumes the authorization row, and inserts the anonymous ballot in the same transaction. A duplicate attempt fails on the consumed flag and on the unique constraint.

Access control:
- `anonymous_ballots` and `ballot_selections`: RLS enabled, **no policies for `anon` or `authenticated`**, and all table privileges revoked. Only `cast_vote` (inserting) and `tally_position` (aggregate counting) touch them. No API route selects from them.
- Aggregate counts are exposed only through `tally_position` and `participation_stats`, which return counts, never rows.

Honest limitations (documented in README and SECURITY_MODEL):
- A database owner or someone with service-role plus raw WAL/log access could attempt timing or ordering correlation. Hour-bucketing and random UUIDs reduce this; they do not eliminate it.
- This is a practical secret-ballot design for a school setting. It is not end-to-end verifiable voting and no cryptographic anonymity is claimed. An independent review is recommended before use in any high-stakes election.

## 4a. Why not store a token on the ballot

Linking an authorization token to the ballot would allow later joining. Instead, consumption and insertion happen atomically inside one transaction, and nothing about the authorization is copied onto the ballot.

## 5. Indexing plan

Foreign keys all indexed; plus `students(school_id, class_id, section_id)`, `candidates(election_id, position_id, status)`, `ballot_selections(candidate_id)`, `anonymous_ballots(election_id, position_id)`, `voting_authorizations(election_id, student_id) WHERE NOT consumed`, `announcements(school_id, published_at DESC)`, audit logs by `(school_id, created_at DESC)`.

## 6. Migrations

Applied in order; each file is idempotent only where noted.

1. `0001_core_schema.sql` — extensions, enums, tables, constraints, indexes.
2. `0002_integrity_triggers.sql` — house requirement, in-use deletion block, candidate locks, audit immutability, election transitions.
3. `0003_voting_functions.sql` — authorization issuing, `cast_vote`, `tally_position`, `participation_stats`.
4. `0004_rls_policies.sql` — RLS and privileges.
5. `0005_seed_sample.sql` — clearly labelled sample data for development only (no votes).
