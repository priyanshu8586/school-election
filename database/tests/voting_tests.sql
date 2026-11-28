-- voting_tests.sql — behavioural tests for schema, privacy and voting rules.
-- Run on a scratch database after migrations 0001-0004 (NOT 0005; it creates its own data).
-- Needs Supabase-like roles (anon, authenticated) and auth.uid(). Prints PASS/FAIL per test.
\set ON_ERROR_STOP off
create temp table t_results(name text, ok boolean, info text);
grant all on t_results to public;

create or replace function pg_temp.expect_error(p_sql text, p_name text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
    insert into t_results values (p_name, false, 'no error raised');
  exception when others then
    insert into t_results values (p_name, sqlerrm like '%'||p_like||'%', sqlerrm);
  end;
end $$;

create or replace function pg_temp.expect_true(p_name text, p_cond boolean) returns void language plpgsql as $$
begin insert into t_results values (p_name, coalesce(p_cond,false), null); end $$;

-- ---------- fixtures (as owner)
insert into schools(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','t-school','Test School');
insert into classes(id,school_id,name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','C10'),
                                               ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','C11');
insert into houses(id,school_id,name) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1','Red'),
                                              ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1','Blue');
-- auth users + admins
insert into auth.users(id) select ('00000000-0000-0000-0000-0000000001'||lpad(i::text,2,'0'))::uuid from generate_series(1,12) i;
insert into admins(id,school_id,auth_user_id,full_name) values
 ('00000000-0000-0000-0000-00000000ad01','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000101','Election Admin'),
 ('00000000-0000-0000-0000-00000000ad02','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000102','Results Admin'),
 ('00000000-0000-0000-0000-00000000ad03','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000103','Student Mgr');
insert into admin_roles(admin_id,role) values ('00000000-0000-0000-0000-00000000ad01','election_admin'),
 ('00000000-0000-0000-0000-00000000ad02','results_manager'),('00000000-0000-0000-0000-00000000ad03','student_manager');
insert into admins(id,school_id,auth_user_id,full_name) values
 ('00000000-0000-0000-0000-00000000ad04','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000110','Credential Mgr');
insert into admin_roles(admin_id,role) values ('00000000-0000-0000-0000-00000000ad04','credential_manager');
insert into sections(id,school_id,class_id,name) values
 ('00000000-0000-0000-0000-0000000000a5','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','A'),
 ('00000000-0000-0000-0000-0000000000a6','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c2','A');
-- students s1..s6 (auth users 04..09)
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status)
select ('00000000-0000-0000-0000-0000000005'||lpad(i::text,2,'0'))::uuid, '00000000-0000-0000-0000-0000000000a1',
       ('00000000-0000-0000-0000-0000000001'||lpad((i+3)::text,2,'0'))::uuid, 'S'||i, 'Student '||i,
       '00000000-0000-0000-0000-0000000000c1', 'active'
from generate_series(1,6) i;
-- positions
insert into election_positions(id,school_id,name,requires_house,max_candidates) values
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','Head Boy',false,null),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000a1','House Captain',true,2);
-- election window currently open
insert into elections(id,school_id,name,start_at,end_at) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','Test Election', now()-interval '1 hour', now()+interval '1 hour');
insert into election_position_links(election_id,position_id) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1'),
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2');

-- ---------- house rules (as election admin via RLS)
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000101';
select pg_temp.expect_error($$insert into candidates(school_id,election_id,position_id,student_id,status)
  values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000501','approved')$$,
  'house captain candidate without house is rejected','house_required_for_position');
select pg_temp.expect_error($$insert into houses(school_id,name) values ('00000000-0000-0000-0000-0000000000a1','  red ')$$,
  'duplicate house name (case-insensitive) rejected','houses_school_name_uq');
insert into candidates(school_id,election_id,position_id,student_id,house_id,status)
  values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000501','00000000-0000-0000-0000-0000000000b1','approved');
insert into candidates(school_id,election_id,position_id,student_id,house_id,status)
  values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000502','00000000-0000-0000-0000-0000000000b2','approved');
select pg_temp.expect_error($$insert into candidates(school_id,election_id,position_id,student_id,house_id,status)
  values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000503','00000000-0000-0000-0000-0000000000b1','pending')$$,
  'max_candidates limit enforced','candidate_limit_reached');
-- Head Boy candidates (no house needed)
insert into candidates(id,school_id,election_id,position_id,student_id,status) values
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000503','approved'),
 ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000504','approved');
select pg_temp.expect_true('application trail recorded', (select count(*) from candidate_applications) >= 4);

-- ---------- election lifecycle
select pg_temp.expect_error($$select transition_election('00000000-0000-0000-0000-0000000000e1','voting_open')$$,
  'cannot jump draft -> voting_open','illegal_status_transition');
select transition_election('00000000-0000-0000-0000-0000000000e1','upcoming');
select pg_temp.expect_error($$update elections set status='voting_open' where id='00000000-0000-0000-0000-0000000000e1'$$,
  'admins cannot set status directly (column privilege)','permission denied');
reset role;
select pg_temp.expect_error($$set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000103';
  select transition_election('00000000-0000-0000-0000-0000000000e1','voting_open')$$,
  'student_manager cannot open voting','not_authorized');
reset role;
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000101';
select transition_election('00000000-0000-0000-0000-0000000000e1','voting_open');
reset role;
select pg_temp.expect_true('12 authorizations created', (select count(*) from voting_authorizations)=12);
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000101';
select pg_temp.expect_error($$insert into candidates(school_id,election_id,position_id,student_id,status)
  values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000505','approved')$$,
  'candidates locked after voting opens','candidates_locked');
select pg_temp.expect_error($$update elections set name='Renamed' where id='00000000-0000-0000-0000-0000000000e1'$$,
  'election edits locked after voting opens','election_locked');
reset role;

-- ---------- voting
-- student 1 (auth ...104) votes
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000104';
select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[]);
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d2']::uuid[])$$,
  'same student cannot vote twice for same position','already_voted');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'candidate from another position rejected','invalid_candidate');
select pg_temp.expect_true('vote status shows voted only for position 1',
  (select voted from my_vote_status('00000000-0000-0000-0000-0000000000e1') where position_id='00000000-0000-0000-0000-0000000000f1')
  and not (select voted from my_vote_status('00000000-0000-0000-0000-0000000000e1') where position_id='00000000-0000-0000-0000-0000000000f2'));
-- ballot privacy: student cannot read ballot tables
select pg_temp.expect_error($$select * from anonymous_ballots$$,'student cannot read anonymous_ballots','permission denied');
select pg_temp.expect_error($$select * from ballot_selections$$,'student cannot read ballot_selections','permission denied');
select pg_temp.expect_error($$select * from voting_authorizations$$,'student cannot read voting_authorizations','permission denied');
select pg_temp.expect_true('student sees only own student row', (select count(*) from students)=1);
select pg_temp.expect_error($$select * from tally_position('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1')$$,
  'student cannot tally','not_authorized');
with u as (update students set is_eligible=false returning 1)
  insert into t_results select 'student cannot edit own eligibility (RLS updates 0 rows)', (select count(*) from u)=0, null;
reset role;
-- student 2..5 vote; student 6 votes by anonymous visitor role attempt
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000105';
select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[]);
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000106';
select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d2']::uuid[]);
reset role;
-- admin cannot read ballots either
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000101';
select pg_temp.expect_error($$select * from ballot_selections$$,'election admin cannot read ballot_selections','permission denied');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000102';
select pg_temp.expect_error($$select * from ballot_selections$$,'results manager cannot read ballot_selections','permission denied');
select pg_temp.expect_error($$select * from tally_position('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1')$$,
  'no live tally while voting is open','tally_unavailable_until_voting_closes');
reset role;
set role anon;
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'anonymous visitor cannot vote','permission denied');
select pg_temp.expect_error($$select * from students$$,'visitor cannot read students','permission denied');
select pg_temp.expect_error($$select * from candidates$$,'visitor cannot read raw candidates','permission denied');
select pg_temp.expect_true('visitor can read public candidate cards with house', (select count(*) from public_candidates where house_name is not null)=2);
reset role;

-- ---------- password-change flag (migration 0006)
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000104';
select complete_password_change();
select pg_temp.expect_true('student clears own must_change_password', (select not must_change_password from students));
reset role;
select pg_temp.expect_true('only the caller row changed', (select count(*) from students where not must_change_password)=1);
set role anon;
select pg_temp.expect_error($$select complete_password_change()$$,'visitor cannot call complete_password_change','permission denied');
reset role;

-- ---------- credentials and roster integrity (migration 0007)
select pg_temp.expect_error($$insert into students(school_id,student_code,full_name,class_id,section_id)
  values ('00000000-0000-0000-0000-0000000000a1','XS1','Wrong Section','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a6')$$,
  'section from another class is rejected','section_not_in_class');
insert into students(school_id,student_code,full_name,class_id,section_id)
  values ('00000000-0000-0000-0000-0000000000a1','XS2','Right Section','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a5');
select pg_temp.expect_true('section from the same class is accepted', exists (select 1 from students where student_code='XS2'));
select pg_temp.expect_error($$update students set section_id='00000000-0000-0000-0000-0000000000a6' where student_code='XS2'$$,
  'moving a student to a foreign section is rejected','section_not_in_class');

set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000110';
select pg_temp.expect_true('credential_manager gets the auth user id and the flag is set',
  prepare_password_reset('00000000-0000-0000-0000-000000000501') = '00000000-0000-0000-0000-000000000104'::uuid);
reset role;
select pg_temp.expect_true('must_change_password is true after reset', (select must_change_password from students where student_code='S1'));
select pg_temp.expect_true('reset was written to admin_activity_logs without secrets',
  (select count(*) from admin_activity_logs where action='student_password_reset' and detail='{}'::jsonb)=1);
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000103';
select pg_temp.expect_error($$select prepare_password_reset('00000000-0000-0000-0000-000000000501')$$,
  'student_manager cannot reset passwords','not_authorized');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000101';
select pg_temp.expect_error($$select prepare_password_reset('00000000-0000-0000-0000-000000000501')$$,
  'election_admin cannot reset passwords','not_authorized');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000104';
select pg_temp.expect_error($$select prepare_password_reset('00000000-0000-0000-0000-000000000501')$$,
  'a student cannot reset passwords','not_authorized');
reset role;
set role anon;
select pg_temp.expect_error($$select prepare_password_reset('00000000-0000-0000-0000-000000000501')$$,'visitor cannot reset passwords','permission denied');
reset role;
-- 0007 bucket block is a no-op on plain PostgreSQL (no storage schema) and must not error: verified by applying the migration.

-- structural privacy checks
select pg_temp.expect_true('anonymous_ballots has no student/auth column',
  not exists (select 1 from information_schema.columns where table_name='anonymous_ballots' and column_name ~ 'student|auth|user'));
select pg_temp.expect_true('ballot_selections has no student/auth column',
  not exists (select 1 from information_schema.columns where table_name='ballot_selections' and column_name ~ 'student|auth|user'));
select pg_temp.expect_true('ballot time bucketed to hour', (select bool_and(cast_hour = date_trunc('hour', cast_hour)) from anonymous_ballots));
select pg_temp.expect_true('ballots stored = votes cast (3 so far)', (select count(*) from anonymous_ballots)=3);
select pg_temp.expect_error($$update ballot_selections set candidate_id=candidate_id$$,'ballots cannot be updated even by owner','append-only');
select pg_temp.expect_error($$delete from anonymous_ballots$$,'ballots cannot be deleted even by owner','append-only');

-- ---------- closing and window
-- expire window then verify cast_vote refuses
select pg_temp.expect_error($$update elections set end_at = now() - interval '1 minute' where id='00000000-0000-0000-0000-0000000000e1'$$,
  'schedule cannot be edited after voting opens','election_locked');
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000101';
select transition_election('00000000-0000-0000-0000-0000000000e1','voting_closed');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000107';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'no voting after election closed','voting_not_open');
reset role;

-- ---------- results
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000102';
select finalize_results('00000000-0000-0000-0000-0000000000e1');
select pg_temp.expect_true('Head Boy: d1=2 votes, d2=1 vote, d1 wins',
  (select vote_count from election_results where candidate_id='00000000-0000-0000-0000-0000000000d1')=2
  and (select vote_count from election_results where candidate_id='00000000-0000-0000-0000-0000000000d2')=1
  and (select is_winner from election_results where candidate_id='00000000-0000-0000-0000-0000000000d1')
  and not (select is_winner from election_results where candidate_id='00000000-0000-0000-0000-0000000000d2'));
select pg_temp.expect_true('House Captain with zero votes is a tie needing review',
  (select bool_and(needs_review) from election_results where position_id='00000000-0000-0000-0000-0000000000f2'));
select pg_temp.expect_error($$select transition_election('00000000-0000-0000-0000-0000000000e1','results_published')$$,
  'results with unresolved tie cannot be published','unresolved_ties_need_review');
reset role;
set role anon;
select pg_temp.expect_true('results hidden from public before publication', (select count(*) from election_results)=0);
reset role;

-- ---------- report
select name, case when ok then 'PASS' else 'FAIL' end as result, case when ok then '' else coalesce(info,'') end as info from t_results order by ok, name;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t_results;
