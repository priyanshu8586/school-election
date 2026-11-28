-- 0001_core_schema.sql
-- Core tables, enums, constraints and indexes for School Election Pro.
-- Target: PostgreSQL 15+ on Supabase (uses auth.users).
-- NOT YET EXECUTED against a database. Run in order with the other migrations.

begin;

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------- enums
create type admin_role as enum (
  'super_admin', 'election_admin', 'student_manager',
  'credential_manager', 'results_manager', 'auditor'
);

create type account_status as enum ('pending', 'active', 'suspended', 'deactivated');

create type election_status as enum (
  'draft', 'upcoming', 'registration_open', 'voting_open',
  'voting_closed', 'results_published', 'archived'
);

create type application_status as enum ('pending', 'approved', 'rejected', 'withdrawn');

create type tie_rule as enum ('manual_review', 'runoff', 'tie_all_win', 'seeded_draw');

create type announcement_kind as enum (
  'general', 'election', 'reminder', 'schedule_update', 'voting_closed', 'results'
);

create type announcement_audience as enum ('public', 'students');

-- ---------------------------------------------------------------- schools
create table schools (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name        text not null check (length(trim(name)) between 2 and 200),
  logo_path   text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- admins
create table admins (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references schools(id) on delete restrict,
  auth_user_id  uuid not null unique references auth.users(id) on delete restrict,
  full_name     text not null check (length(trim(full_name)) between 2 and 150),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
create index admins_school_idx on admins(school_id);

create table admin_roles (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references admins(id) on delete cascade,
  role        admin_role not null,
  granted_at  timestamptz not null default now(),
  unique (admin_id, role)
);

-- ---------------------------------------------------------------- classes / sections / houses
create table classes (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references schools(id) on delete restrict,
  name        text not null check (length(trim(name)) between 1 and 50),
  sort_order  int  not null default 0,
  unique (school_id, name),
  unique (id, school_id)
);

create table sections (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references schools(id) on delete restrict,
  class_id    uuid not null,
  name        text not null check (length(trim(name)) between 1 and 20),
  unique (class_id, name),
  unique (id, school_id),
  foreign key (class_id, school_id) references classes(id, school_id) on delete cascade
);

create table houses (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references schools(id) on delete restrict,
  name        text not null check (length(trim(name)) between 1 and 60),
  color_hex   text not null default '#243B80' check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  logo_path   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (id, school_id)
);
-- No duplicate house names within a school (case-insensitive).
create unique index houses_school_name_uq on houses (school_id, lower(trim(name)));

-- ---------------------------------------------------------------- students
create table students (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references schools(id) on delete restrict,
  auth_user_id    uuid unique references auth.users(id) on delete set null,
  student_code    text not null check (student_code ~ '^[A-Za-z0-9._-]{2,40}$'),
  full_name       text not null check (length(trim(full_name)) between 2 and 150),
  class_id        uuid not null,
  section_id      uuid,
  house_id        uuid,
  account_status  account_status not null default 'pending',
  is_eligible     boolean not null default true,
  must_change_password boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (school_id, student_code),
  unique (id, school_id),
  foreign key (class_id, school_id) references classes(id, school_id),
  foreign key (section_id, school_id) references sections(id, school_id),
  foreign key (house_id, school_id) references houses(id, school_id)
);
create index students_scope_idx on students(school_id, class_id, section_id);
create index students_house_idx on students(house_id);

-- ---------------------------------------------------------------- positions (library per school)
create table election_positions (
  id                    uuid primary key default gen_random_uuid(),
  school_id             uuid not null references schools(id) on delete restrict,
  name                  text not null check (length(trim(name)) between 2 and 100),
  description           text check (length(description) <= 2000),
  icon_path             text,
  max_candidates        int  check (max_candidates is null or max_candidates between 1 and 200),
  winner_count          int  not null default 1 check (winner_count between 1 and 50),
  max_votes_per_voter   int  not null default 1 check (max_votes_per_voter between 1 and 50),
  requires_house        boolean not null default false,
  eligible_class_ids    uuid[] not null default '{}',   -- empty = all classes
  tie_rule              tie_rule not null default 'manual_review',
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  unique (id, school_id),
  check (max_votes_per_voter <= winner_count)
);
create unique index positions_school_name_uq on election_positions (school_id, lower(trim(name)));

-- ---------------------------------------------------------------- elections
create table elections (
  id                  uuid primary key default gen_random_uuid(),
  school_id           uuid not null references schools(id) on delete restrict,
  name                text not null check (length(trim(name)) between 3 and 150),
  description         text check (length(description) <= 5000),
  banner_path         text,
  start_at            timestamptz not null,
  end_at              timestamptz not null,
  status              election_status not null default 'draft',
  eligible_class_ids  uuid[] not null default '{}',     -- empty = all classes
  eligible_section_ids uuid[] not null default '{}',    -- empty = all sections
  rules_text          text check (length(rules_text) <= 10000),
  results_visible     boolean not null default false,
  created_by          uuid references admins(id) on delete set null,
  created_at          timestamptz not null default now(),
  check (end_at > start_at),
  unique (id, school_id)
);
create index elections_school_status_idx on elections(school_id, status);

create table election_position_links (
  id            uuid primary key default gen_random_uuid(),
  election_id   uuid not null references elections(id) on delete cascade,
  position_id   uuid not null references election_positions(id) on delete restrict,
  sort_order    int not null default 0,
  unique (election_id, position_id)
);
create index epl_position_idx on election_position_links(position_id);

-- ---------------------------------------------------------------- candidates
create table candidates (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references schools(id) on delete restrict,
  election_id    uuid not null references elections(id) on delete cascade,
  position_id    uuid not null references election_positions(id) on delete restrict,
  student_id     uuid not null references students(id) on delete restrict,
  house_id       uuid references houses(id) on delete restrict,
  photo_path     text,
  symbol_label   text check (length(symbol_label) <= 60),
  symbol_path    text,
  introduction   text check (length(introduction) <= 1000),
  achievements   text check (length(achievements) <= 3000),
  manifesto      text check (length(manifesto) <= 8000),
  status         application_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (election_id, position_id, student_id),
  unique (id, election_id, position_id)
);
create index candidates_lookup_idx on candidates(election_id, position_id, status);
create index candidates_house_idx on candidates(house_id);

create table candidate_applications (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates(id) on delete cascade,
  status        application_status not null,
  note          text check (length(note) <= 2000),
  reviewed_by   uuid references admins(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index candidate_applications_candidate_idx on candidate_applications(candidate_id);

-- ---------------------------------------------------------------- identity side of voting
create table voter_eligibility (
  id           uuid primary key default gen_random_uuid(),
  election_id  uuid not null references elections(id) on delete cascade,
  student_id   uuid not null references students(id) on delete restrict,
  created_at   timestamptz not null default now(),
  unique (election_id, student_id)
);
create index voter_eligibility_student_idx on voter_eligibility(student_id);

-- One single-use permission per (election, position, student). Holds NO candidate information.
create table voting_authorizations (
  id           uuid primary key default gen_random_uuid(),
  election_id  uuid not null references elections(id) on delete cascade,
  position_id  uuid not null references election_positions(id) on delete restrict,
  student_id   uuid not null references students(id) on delete restrict,
  consumed     boolean not null default false,
  consumed_on  date,                      -- date only, deliberately not a timestamp
  created_at   timestamptz not null default now(),
  unique (election_id, position_id, student_id),
  check ((consumed and consumed_on is not null) or (not consumed and consumed_on is null))
);
create index voting_auth_open_idx on voting_authorizations(election_id, student_id) where not consumed;

-- ---------------------------------------------------------------- choice side of voting (NO identity columns)
create table anonymous_ballots (
  id           uuid primary key default gen_random_uuid(),
  election_id  uuid not null references elections(id) on delete restrict,
  position_id  uuid not null references election_positions(id) on delete restrict,
  cast_hour    timestamptz not null,      -- bucketed to the hour by cast_vote
  unique (id, election_id, position_id)
);
create index anonymous_ballots_scope_idx on anonymous_ballots(election_id, position_id);

create table ballot_selections (
  id           uuid primary key default gen_random_uuid(),
  ballot_id    uuid not null,
  election_id  uuid not null,
  position_id  uuid not null,
  candidate_id uuid not null,
  unique (ballot_id, candidate_id),
  foreign key (ballot_id, election_id, position_id)
    references anonymous_ballots(id, election_id, position_id) on delete restrict,
  foreign key (candidate_id, election_id, position_id)
    references candidates(id, election_id, position_id) on delete restrict
);
create index ballot_selections_candidate_idx on ballot_selections(candidate_id);
create index ballot_selections_scope_idx on ballot_selections(election_id, position_id);

-- ---------------------------------------------------------------- results
create table election_results (
  id            uuid primary key default gen_random_uuid(),
  election_id   uuid not null references elections(id) on delete cascade,
  position_id   uuid not null references election_positions(id) on delete restrict,
  candidate_id  uuid not null references candidates(id) on delete restrict,
  vote_count    int  not null check (vote_count >= 0),
  rank          int  not null check (rank >= 1),
  is_winner     boolean not null default false,
  needs_review  boolean not null default false,   -- tie or unresolved
  computed_at   timestamptz not null default now(),
  published     boolean not null default false,
  unique (election_id, position_id, candidate_id)
);
create index election_results_scope_idx on election_results(election_id, position_id);

-- ---------------------------------------------------------------- announcements
create table announcements (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references schools(id) on delete restrict,
  election_id   uuid references elections(id) on delete set null,
  kind          announcement_kind not null default 'general',
  audience      announcement_audience not null default 'public',
  title         text not null check (length(trim(title)) between 3 and 200),
  body          text not null check (length(body) between 1 and 5000),
  published_at  timestamptz,
  expires_at    timestamptz,
  created_by    uuid references admins(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index announcements_public_idx on announcements(school_id, published_at desc);

-- ---------------------------------------------------------------- logs
create table election_audit_logs (
  id           bigint generated always as identity primary key,
  school_id    uuid not null references schools(id),
  election_id  uuid references elections(id) on delete set null,
  actor_admin  uuid references admins(id) on delete set null,
  action       text not null,
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index election_audit_idx on election_audit_logs(school_id, created_at desc);

create table admin_activity_logs (
  id           bigint generated always as identity primary key,
  school_id    uuid not null references schools(id),
  admin_id     uuid references admins(id) on delete set null,
  action       text not null,
  entity_type  text,
  entity_id    uuid,
  ip_hash      text,
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index admin_activity_idx on admin_activity_logs(school_id, created_at desc);

create table ai_interactions (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references schools(id),
  actor_kind     text not null check (actor_kind in ('student', 'admin', 'visitor')),
  feature        text not null,
  prompt_hash    text not null,
  prompt_text    text,                    -- stored only for admin features, purged by retention job
  refused        boolean not null default false,
  tokens_in      int,
  tokens_out     int,
  created_at     timestamptz not null default now()
);
create index ai_interactions_idx on ai_interactions(school_id, created_at desc);

commit;
