-- results_ties.sql — tests for migration 0009 (results overview, tie resolution, draw).
\set ON_ERROR_STOP off
create temp table t_results(name text, ok boolean, info text);
grant all on t_results to public;
create or replace function pg_temp.expect_error(p_sql text, p_name text, p_like text) returns void language plpgsql as $$
begin begin execute p_sql; insert into t_results values (p_name, false, 'no error raised');
  exception when others then insert into t_results values (p_name, sqlerrm like '%'||p_like||'%', sqlerrm); end; end $$;
create or replace function pg_temp.expect_true(p_name text, p_cond boolean) returns void language plpgsql as $$
begin insert into t_results values (p_name, coalesce(p_cond,false), null); end $$;

insert into schools(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','rt-school','Results School');
insert into classes(id,school_id,name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','C10');
insert into auth.users(id) select ('00000000-0000-0000-0000-0000000004'||lpad(i::text,2,'0'))::uuid from generate_series(1,12) i;
-- admins 01 results_manager, 02 election_admin, 03 auditor ; voters 04..08
insert into admins(id,school_id,auth_user_id,full_name) values
 ('00000000-0000-0000-0000-00000000ad01','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000401','Results Manager'),
 ('00000000-0000-0000-0000-00000000ad02','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000402','Election Admin'),
 ('00000000-0000-0000-0000-00000000ad03','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000403','Auditor');
insert into admin_roles(admin_id,role) values ('00000000-0000-0000-0000-00000000ad01','results_manager'),('00000000-0000-0000-0000-00000000ad02','election_admin'),('00000000-0000-0000-0000-00000000ad03','auditor');
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status)
select ('00000000-0000-0000-0000-0000000009'||lpad(i::text,2,'0'))::uuid,'00000000-0000-0000-0000-0000000000a1'::uuid,('00000000-0000-0000-0000-0000000004'||lpad((i+3)::text,2,'0'))::uuid,'V'||i,'Voter '||i,'00000000-0000-0000-0000-0000000000c1'::uuid,'active'::account_status from generate_series(1,5) i;
insert into students(id,school_id,student_code,full_name,class_id,account_status)
select ('00000000-0000-0000-0000-0000000007'||lpad(i::text,2,'0'))::uuid,'00000000-0000-0000-0000-0000000000a1','K'||i,'Cand '||i,'00000000-0000-0000-0000-0000000000c1','active' from generate_series(1,6) i;
insert into election_positions(id,school_id,name,winner_count,max_votes_per_voter,tie_rule) values
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','Manual Tie',1,1,'manual_review'),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000a1','Draw Tie',1,1,'seeded_draw'),
 ('00000000-0000-0000-0000-0000000000f3','00000000-0000-0000-0000-0000000000a1','All Win Tie',1,1,'tie_all_win'),
 ('00000000-0000-0000-0000-0000000000f4','00000000-0000-0000-0000-0000000000a1','Clear Winner',1,1,'manual_review');
insert into elections(id,school_id,name,start_at,end_at) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','Results Election', now()-interval '1 hour', now()+interval '1 hour');
insert into election_position_links(election_id,position_id)
 select '00000000-0000-0000-0000-0000000000e1', ('00000000-0000-0000-0000-0000000000f'||i)::uuid from generate_series(1,4) i;
-- candidates: f1: d11,d12,d13 ; f2: d21,d22 ; f3: d31,d32 ; f4: d41,d42
insert into candidates(id,school_id,election_id,position_id,student_id,status)
 select ('00000000-0000-0000-0000-0000000000'||c.cid)::uuid,'00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1',('00000000-0000-0000-0000-0000000000f'||c.p)::uuid,('00000000-0000-0000-0000-0000000007'||lpad(c.s::text,2,'0'))::uuid,'approved'
 from (values ('d1',1,1),('d2',1,2),('d3',1,3),('b1',2,1),('b2',2,2),('c1',3,1),('c2',3,2),('a1',4,1),('a2',4,2)) c(cid,p,s);
update elections set status='upcoming' where id='00000000-0000-0000-0000-0000000000e1';
update elections set status='voting_open' where id='00000000-0000-0000-0000-0000000000e1';
select issue_voting_authorizations('00000000-0000-0000-0000-0000000000e1');
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000404'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000405'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000406'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d2']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000407'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d2']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000408'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d3']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000404'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000b1']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000405'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2',array['00000000-0000-0000-0000-0000000000b2']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000404'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f3',array['00000000-0000-0000-0000-0000000000c1']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000405'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f3',array['00000000-0000-0000-0000-0000000000c2']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000404'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f4',array['00000000-0000-0000-0000-0000000000a1']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000405'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f4',array['00000000-0000-0000-0000-0000000000a1']::uuid[]); reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000406'; select cast_vote('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f4',array['00000000-0000-0000-0000-0000000000a2']::uuid[]); reset role;

-- before closing: nobody can tally or finalize
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000401';
select pg_temp.expect_error($$select * from results_overview('00000000-0000-0000-0000-0000000000e1')$$,'overview refused while voting is open','tally_unavailable');
select pg_temp.expect_error($$select finalize_results('00000000-0000-0000-0000-0000000000e1')$$,'finalize refused while voting is open','voting_closed');
reset role;
update elections set status='voting_closed' where id='00000000-0000-0000-0000-0000000000e1';

-- finalize: results manager only
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000402';
select pg_temp.expect_error($$select finalize_results('00000000-0000-0000-0000-0000000000e1')$$,'election_admin cannot finalize','not_authorized');
select pg_temp.expect_error($$select * from results_overview('00000000-0000-0000-0000-0000000000e1')$$,'election_admin cannot read results','not_authorized');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000401';
select finalize_results('00000000-0000-0000-0000-0000000000e1');
reset role;
select pg_temp.expect_true('manual tie flagged (2 tied at top, 1 slot)', (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f1' and needs_review)=2);
select pg_temp.expect_true('clear winner is not flagged', (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f4' and needs_review)=0
  and (select candidate_id from election_results where position_id='00000000-0000-0000-0000-0000000000f4' and is_winner)='00000000-0000-0000-0000-0000000000a1'::uuid);
select pg_temp.expect_true('tie_all_win: both win, nothing to review', (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f3' and is_winner)=2
  and (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f3' and needs_review)=0);

-- auditor can read, with names; counts match the cast votes
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000403';
select pg_temp.expect_true('auditor sees overview with names and votes', (select vote_count from results_overview('00000000-0000-0000-0000-0000000000e1') where candidate_name='Cand 1' and position_name='Manual Tie')=2);
select pg_temp.expect_error($$select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[],'manual_decision','x reason')$$,'auditor cannot resolve ties','not_authorized');
reset role;

-- publishing is blocked while ties are open
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000401';
select pg_temp.expect_error($$select transition_election('00000000-0000-0000-0000-0000000000e1','results_published')$$,'publish blocked with open ties','unresolved_ties_need_review');

-- resolve_tie validation
select pg_temp.expect_error($$select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d3']::uuid[],'manual_decision','chosen by panel')$$,'winner must be one of the tied','invalid_tie_resolution');
select pg_temp.expect_error($$select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d2']::uuid[],'manual_decision','chosen by panel')$$,'too many winners refused','invalid_tie_resolution');
select pg_temp.expect_error($$select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[],'manual_decision','')$$,'a reason is required','needs_a_reason');
select pg_temp.expect_error($$select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f4',array['00000000-0000-0000-0000-0000000000a1']::uuid[],'manual_decision','nothing to resolve')$$,'no tie, nothing to resolve','no_tie_to_resolve');
select pg_temp.expect_error($$select draw_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1')$$,'draw refused for a manual_review position','position_does_not_use_a_draw');
select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d2']::uuid[],'manual_decision','Decided by the election committee on the day');
select draw_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f2');
reset role;
select pg_temp.expect_true('manual decision recorded: d2 wins, d1 does not, no review left',
  (select is_winner from election_results where candidate_id='00000000-0000-0000-0000-0000000000d2')
  and not (select is_winner from election_results where candidate_id='00000000-0000-0000-0000-0000000000d1')
  and (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f1' and needs_review)=0);
select pg_temp.expect_true('draw: exactly one winner, tie cleared', (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f2' and is_winner)=1
  and (select count(*) from election_results where position_id='00000000-0000-0000-0000-0000000000f2' and needs_review)=0);
select pg_temp.expect_true('both decisions are in the audit log', (select count(*) from election_audit_logs where election_id='00000000-0000-0000-0000-0000000000e1' and action='tie_resolved')=2
  and (select detail->>'note' from election_audit_logs where action='tie_resolved' and detail->>'method'='manual_decision') like 'Decided by%');

-- now publishing works
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000401';
select transition_election('00000000-0000-0000-0000-0000000000e1','results_published');
select pg_temp.expect_error($$select resolve_tie('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1',array['00000000-0000-0000-0000-0000000000d1']::uuid[],'manual_decision','changing my mind')$$,'no tie edits after publication','voting_closed');
reset role;
select pg_temp.expect_true('published rows visible to the public', (select count(*) from election_results where published)=9 );
set role anon;
select pg_temp.expect_true('anon reads published results only after publication', (select count(*) from election_results)=9);
select pg_temp.expect_error($$select * from results_overview('00000000-0000-0000-0000-0000000000e1')$$,'anon cannot call results_overview','permission denied');
reset role;

select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t_results;
select name, case when ok then 'PASS' else 'FAIL' end as result, info from t_results order by ok, name;
