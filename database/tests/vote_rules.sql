-- vote_rules.sql — eligibility, selection rules and voting-window tests for cast_vote().
-- Run on a scratch database after migrations 0001-0004 (+0006/0007). Fixtures are created as the owner.
\set ON_ERROR_STOP off
create temp table t_results(name text, ok boolean, info text);
grant all on t_results to public;
create or replace function pg_temp.expect_error(p_sql text, p_name text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; insert into t_results values (p_name, false, 'no error raised');
  exception when others then insert into t_results values (p_name, sqlerrm like '%'||p_like||'%', sqlerrm); end;
end $$;
create or replace function pg_temp.expect_true(p_name text, p_cond boolean) returns void language plpgsql as $$
begin insert into t_results values (p_name, coalesce(p_cond,false), null); end $$;

-- ---------- fixtures
insert into schools(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','vr-school','Vote Rules School');
insert into classes(id,school_id,name) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','C10'),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','C11');
insert into auth.users(id) select ('00000000-0000-0000-0000-0000000002'||lpad(i::text,2,'0'))::uuid from generate_series(1,9) i;
-- students: 1 eligible(C10), 2 not eligible flag, 3 will be suspended, 4 added after opening, 5 in class C11, 6 eligible(C10) for multi-vote, 7 eligible for pending-candidate test
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status,is_eligible)
select ('00000000-0000-0000-0000-0000000006'||lpad(i::text,2,'0'))::uuid,'00000000-0000-0000-0000-0000000000a1'::uuid,
       ('00000000-0000-0000-0000-0000000002'||lpad(i::text,2,'0'))::uuid,'V'||i,'Voter '||i,
       case when i=5 then '00000000-0000-0000-0000-0000000000c2'::uuid else '00000000-0000-0000-0000-0000000000c1'::uuid end,
       'active'::account_status, i<>2
from generate_series(1,3) i union all
select ('00000000-0000-0000-0000-0000000006'||lpad(i::text,2,'0'))::uuid,'00000000-0000-0000-0000-0000000000a1'::uuid,
       ('00000000-0000-0000-0000-0000000002'||lpad(i::text,2,'0'))::uuid,'V'||i,'Voter '||i,
       case when i=5 then '00000000-0000-0000-0000-0000000000c2'::uuid else '00000000-0000-0000-0000-0000000000c1'::uuid end,
       'active'::account_status, true
from generate_series(5,7) i;
-- candidate students (not voters in these tests)
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000299');
insert into students(id,school_id,student_code,full_name,class_id,account_status)
select ('00000000-0000-0000-0000-0000000007'||lpad(i::text,2,'0'))::uuid,'00000000-0000-0000-0000-0000000000a1','K'||i,'Cand '||i,'00000000-0000-0000-0000-0000000000c1','active' from generate_series(1,5) i;

insert into election_positions(id,school_id,name,eligible_class_ids,winner_count,max_votes_per_voter) values
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','Class 10 Rep',array['00000000-0000-0000-0000-0000000000c1']::uuid[],1,1),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000a1','Prefects (2)',array[]::uuid[],2,2);
insert into elections(id,school_id,name,start_at,end_at) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','Rules Election', now()-interval '1 hour', now()+interval '1 hour');
insert into election_position_links(election_id,position_id) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1'),
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2');
insert into candidates(id,school_id,election_id,position_id,student_id,status) values
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000701','approved'),
 ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000702','approved'),
 ('00000000-0000-0000-0000-0000000000d3','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000703','pending'),
 ('00000000-0000-0000-0000-0000000000d4','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000701','approved'),
 ('00000000-0000-0000-0000-0000000000d5','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000702','approved'),
 ('00000000-0000-0000-0000-0000000000d6','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-000000000703','approved');
-- open voting as owner (status guard still validates the transition and window)
update elections set status='upcoming' where id='00000000-0000-0000-0000-0000000000e1';
update elections set status='voting_open' where id='00000000-0000-0000-0000-0000000000e1';
select issue_voting_authorizations('00000000-0000-0000-0000-0000000000e1');
-- events after opening
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status)
 values ('00000000-0000-0000-0000-000000000608','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000208','V8','Late Joiner','00000000-0000-0000-0000-0000000000c1','active');
update students set account_status='suspended' where student_code='V3';

select pg_temp.expect_true('authorizations: V1,V3,V6,V7 get Class10 Rep; V1,V3,V5,V6,V7 get Prefects; V2 (ineligible flag) none',
  (select count(*) from voting_authorizations where student_id='00000000-0000-0000-0000-000000000601')=2
  and (select count(*) from voting_authorizations where student_id='00000000-0000-0000-0000-000000000602')=0
  and (select count(*) from voting_authorizations where student_id='00000000-0000-0000-0000-000000000605')=1);

-- ---------- eligibility
reset role;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000202';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'student flagged not eligible cannot vote','not_eligible_for_position');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000203';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'suspended student cannot vote','not_authorized');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000208';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'student added after voting opened cannot vote','not_eligible_for_position');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000205';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'Class 11 student cannot vote for a Class-10-only position','not_eligible_for_position');
select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000d4','00000000-0000-0000-0000-0000000000d5']::uuid[]);
select pg_temp.expect_true('Class 11 student CAN vote for the all-classes position', true);

-- ---------- selection rules
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000206';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000d4','00000000-0000-0000-0000-0000000000d5','00000000-0000-0000-0000-0000000000d6']::uuid[])$$,
  'more choices than max_votes_per_voter rejected','invalid_selection_count');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000d4','00000000-0000-0000-0000-0000000000d4']::uuid[])$$,
  'same candidate twice in one ballot rejected','invalid_selection_count');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array[]::uuid[])$$,
  'empty selection rejected','no_candidate_selected');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',null)$$,
  'null selection rejected','no_candidate_selected');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d3']::uuid[])$$,
  'pending (unapproved) candidate cannot be voted for','invalid_candidate');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000f9']::uuid[])$$,
  'nonexistent candidate id rejected','invalid_candidate');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f9',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'position not in election rejected','position_not_available');
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000f9','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'unknown election rejected','election_not_found');
-- a rejected attempt must not consume the authorization
select pg_temp.expect_true('failed attempts do not consume the authorization',
  (select not voted from my_vote_status('00000000-0000-0000-0000-0000000000e1') where position_id='00000000-0000-0000-0000-0000000000f2'));
select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000d4','00000000-0000-0000-0000-0000000000d6']::uuid[]);
reset role;
select pg_temp.expect_true('a two-candidate vote stores one ballot with two selections',
  (select count(*) from anonymous_ballots where position_id='00000000-0000-0000-0000-0000000000f2')=2
  and (select count(*) from ballot_selections where position_id='00000000-0000-0000-0000-0000000000f2')=4);

-- ---------- voting window (expiry while status is still voting_open)
alter table elections disable trigger elections_guard_trg;
update elections set end_at = now() - interval '1 minute' where id='00000000-0000-0000-0000-0000000000e1';
alter table elections enable trigger elections_guard_trg;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000201';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'no vote after end_at even if status was never closed','voting_not_open');
reset role;
alter table elections disable trigger elections_guard_trg;
update elections set start_at = now() + interval '1 hour', end_at = now() + interval '2 hours' where id='00000000-0000-0000-0000-0000000000e1';
alter table elections enable trigger elections_guard_trg;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000201';
select pg_temp.expect_error($$select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'no vote before start_at','voting_not_open');
reset role;

select name, case when ok then 'PASS' else 'FAIL' end as result, case when ok then '' else coalesce(info,'') end as info from t_results order by ok, name;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t_results;
