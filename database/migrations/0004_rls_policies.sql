-- 0004_rls_policies.sql
-- Row Level Security and table privileges.
-- Principle: deny by default. Table privileges are revoked, then granted narrowly.
-- Ballot tables get no grants and no policies for any app role.
-- NOT YET EXECUTED against a database.

begin;

-- New tables in public must not be open by default (Supabase grants broadly otherwise).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- ------------------------------------------------------------------ enable RLS everywhere
alter table schools                 enable row level security;
alter table admins                  enable row level security;
alter table admin_roles             enable row level security;
alter table classes                 enable row level security;
alter table sections                enable row level security;
alter table houses                  enable row level security;
alter table students                enable row level security;
alter table election_positions      enable row level security;
alter table elections               enable row level security;
alter table election_position_links enable row level security;
alter table candidates              enable row level security;
alter table candidate_applications  enable row level security;
alter table voter_eligibility       enable row level security;
alter table voting_authorizations   enable row level security;
alter table anonymous_ballots       enable row level security;
alter table ballot_selections       enable row level security;
alter table election_results        enable row level security;
alter table announcements           enable row level security;
alter table election_audit_logs     enable row level security;
alter table admin_activity_logs     enable row level security;
alter table ai_interactions         enable row level security;

-- Ballot-side and identity-side voting tables get no policy and no grant for app roles.
-- Only SECURITY DEFINER functions (running as the table owner) touch them.
-- FORCE ROW LEVEL SECURITY is deliberately NOT used: it would also block those
-- owner-run functions, including cast_vote. Service-role access is covered in
-- docs/SECURITY_MODEL.md (restrict and never use it on these tables).

-- ------------------------------------------------------------------ schools
grant select on schools to anon, authenticated;
grant update (name, logo_path) on schools to authenticated;

create policy schools_public_read on schools for select using (true);
create policy schools_super_update on schools for update to authenticated
  using (has_admin_role(id, array['super_admin']::admin_role[]))
  with check (has_admin_role(id, array['super_admin']::admin_role[]));

-- ------------------------------------------------------------------ admins and roles
grant select, insert, update, delete on admins, admin_roles to authenticated;

create policy admins_read on admins for select to authenticated
  using (auth_user_id = auth.uid() or has_admin_role(school_id, array['super_admin']::admin_role[]));
create policy admins_super_write on admins for all to authenticated
  using (has_admin_role(school_id, array['super_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['super_admin']::admin_role[]));

create policy admin_roles_read on admin_roles for select to authenticated
  using (exists (select 1 from admins a where a.id = admin_id
                 and (a.auth_user_id = auth.uid()
                      or has_admin_role(a.school_id, array['super_admin']::admin_role[]))));
create policy admin_roles_super_write on admin_roles for all to authenticated
  using (exists (select 1 from admins a where a.id = admin_id
                 and has_admin_role(a.school_id, array['super_admin']::admin_role[])))
  with check (exists (select 1 from admins a where a.id = admin_id
                      and has_admin_role(a.school_id, array['super_admin']::admin_role[])));

-- ------------------------------------------------------------------ classes, sections
grant select, insert, update, delete on classes, sections to authenticated;

create policy classes_read on classes for select to authenticated
  using (school_id = current_school_id());
create policy classes_write on classes for all to authenticated
  using (has_admin_role(school_id, array['student_manager', 'election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['student_manager', 'election_admin']::admin_role[]));

create policy sections_read on sections for select to authenticated
  using (school_id = current_school_id());
create policy sections_write on sections for all to authenticated
  using (has_admin_role(school_id, array['student_manager', 'election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['student_manager', 'election_admin']::admin_role[]));

-- ------------------------------------------------------------------ houses (names are public: shown on cards)
grant select on houses to anon;
grant select, insert, update, delete on houses to authenticated;

create policy houses_public_read on houses for select to anon, authenticated
  using (is_active or has_admin_role(school_id, null));
create policy houses_write on houses for all to authenticated
  using (has_admin_role(school_id, array['election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['election_admin']::admin_role[]));

-- ------------------------------------------------------------------ students (never public)
grant select, insert, update, delete on students to authenticated;

create policy students_read_own on students for select to authenticated
  using (auth_user_id = auth.uid());
create policy students_admin_read on students for select to authenticated
  using (has_admin_role(school_id, array['student_manager', 'credential_manager', 'election_admin']::admin_role[]));
create policy students_admin_write on students for all to authenticated
  using (has_admin_role(school_id, array['student_manager']::admin_role[]))
  with check (has_admin_role(school_id, array['student_manager']::admin_role[]));

-- ------------------------------------------------------------------ positions
grant select on election_positions to anon;
grant select, insert, update, delete on election_positions to authenticated;

create policy positions_public_read on election_positions for select to anon, authenticated
  using (is_active or has_admin_role(school_id, null));
create policy positions_write on election_positions for all to authenticated
  using (has_admin_role(school_id, array['election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['election_admin']::admin_role[]));

-- ------------------------------------------------------------------ elections
-- Status and results_visible change only through transition_election().
grant select on elections to anon;
grant select, delete on elections to authenticated;
grant insert (school_id, name, description, banner_path, start_at, end_at,
              eligible_class_ids, eligible_section_ids, rules_text, created_by)
  on elections to authenticated;
grant update (name, description, banner_path, start_at, end_at,
              eligible_class_ids, eligible_section_ids, rules_text)
  on elections to authenticated;

create policy elections_public_read on elections for select to anon, authenticated
  using (status <> 'draft' or has_admin_role(school_id, null));
create policy elections_admin_write on elections for all to authenticated
  using (has_admin_role(school_id, array['election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['election_admin']::admin_role[]));

grant select on election_position_links to anon;
grant select, insert, update, delete on election_position_links to authenticated;

create policy links_public_read on election_position_links for select to anon, authenticated
  using (exists (select 1 from elections e where e.id = election_id
                 and (e.status <> 'draft' or has_admin_role(e.school_id, null))));
create policy links_admin_write on election_position_links for all to authenticated
  using (exists (select 1 from elections e where e.id = election_id
                 and has_admin_role(e.school_id, array['election_admin']::admin_role[])))
  with check (exists (select 1 from elections e where e.id = election_id
                      and has_admin_role(e.school_id, array['election_admin']::admin_role[])));

-- ------------------------------------------------------------------ candidates
-- Raw table is admin-only. Visitors and students read the public_candidates view.
grant select, insert, update, delete on candidates to authenticated;
grant select on candidate_applications to authenticated;

create policy candidates_admin_all on candidates for all to authenticated
  using (has_admin_role(school_id, array['election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['election_admin']::admin_role[]));
create policy candidates_admin_read on candidates for select to authenticated
  using (has_admin_role(school_id, array['auditor', 'results_manager']::admin_role[]));

create policy candidate_applications_read on candidate_applications for select to authenticated
  using (exists (select 1 from candidates c where c.id = candidate_id
                 and has_admin_role(c.school_id, array['election_admin', 'auditor']::admin_role[])));

-- Safe public projection: approved candidates of non-draft elections only.
-- Exposes names and class info the public candidate pages need, never student codes or ids.
create or replace view public_candidates
with (security_invoker = false) as
select
  c.id              as candidate_id,
  c.election_id,
  c.position_id,
  s.full_name       as full_name,
  cl.name           as class_name,
  sec.name          as section_name,
  c.house_id,
  h.name            as house_name,
  h.color_hex       as house_color,
  c.photo_path,
  c.symbol_label,
  c.symbol_path,
  c.introduction,
  c.achievements,
  c.manifesto
from candidates c
join elections e   on e.id = c.election_id and e.status <> 'draft'
join students s    on s.id = c.student_id
join classes cl    on cl.id = s.class_id
left join sections sec on sec.id = s.section_id
left join houses h on h.id = c.house_id
where c.status = 'approved';

grant select on public_candidates to anon, authenticated;

-- ------------------------------------------------------------------ voting tables: NO grants, NO policies
-- (privileges were revoked above; access happens only through SECURITY DEFINER functions)

-- ------------------------------------------------------------------ results
grant select on election_results to anon, authenticated;

create policy results_public_read on election_results for select to anon, authenticated
  using (published and exists (select 1 from elections e
                               where e.id = election_id and e.status = 'results_published' and e.results_visible));
create policy results_admin_read on election_results for select to authenticated
  using (exists (select 1 from elections e where e.id = election_id
                 and has_admin_role(e.school_id, array['results_manager', 'auditor']::admin_role[])));

-- ------------------------------------------------------------------ announcements
grant select on announcements to anon;
grant select, insert, update, delete on announcements to authenticated;

create policy announcements_public_read on announcements for select to anon, authenticated
  using (
    published_at is not null and published_at <= now()
    and (expires_at is null or expires_at > now())
    and (audience = 'public' or (audience = 'students' and school_id = current_school_id()))
  );
create policy announcements_admin_all on announcements for all to authenticated
  using (has_admin_role(school_id, array['election_admin']::admin_role[]))
  with check (has_admin_role(school_id, array['election_admin']::admin_role[]));

-- ------------------------------------------------------------------ logs (read-only for auditors; writes via functions/server)
grant select on election_audit_logs, admin_activity_logs, ai_interactions to authenticated;

create policy election_audit_read on election_audit_logs for select to authenticated
  using (has_admin_role(school_id, array['auditor']::admin_role[]));
create policy admin_activity_read on admin_activity_logs for select to authenticated
  using (has_admin_role(school_id, array['auditor']::admin_role[]));
create policy ai_interactions_read on ai_interactions for select to authenticated
  using (has_admin_role(school_id, array['auditor']::admin_role[]));

commit;
