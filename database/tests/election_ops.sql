-- election_ops.sql — tests for migration 0008 (dashboard stats, position replacement, auto-close).
\set ON_ERROR_STOP off
create temp table t_results(name text, ok boolean, info text);
grant all on t_results to public;
create or replace function pg_temp.expect_error(p_sql text, p_name text, p_like text) returns void language plpgsql as $$
begin begin execute p_sql; insert into t_results values (p_name, false, 'no error raised');
  exception when others then insert into t_results values (p_name, sqlerrm like '%'||p_like||'%', sqlerrm); end; end $$;
create or replace function pg_temp.expect_true(p_name text, p_cond boolean) returns void language plpgsql as $$
begin insert into t_results values (p_name, coalesce(p_cond,false), null); end $$;

insert into schools(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','eo-school','EO School');
insert into classes(id,school_id,name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','C10');
insert into houses(school_id,name) values ('00000000-0000-0000-0000-0000000000a1','Red'),('00000000-0000-0000-0000-0000000000a1','Blue');
insert into auth.users(id) select ('00000000-0000-0000-0000-0000000003'||lpad(i::text,2,'0'))::uuid from generate_series(1,6) i;
insert into admins(id,school_id,auth_user_id,full_name) values
 ('00000000-0000-0000-0000-00000000ad01','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000301','Election Admin'),
 ('00000000-0000-0000-0000-00000000ad02','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000302','Auditor');
insert into admin_roles(admin_id,role) values ('00000000-0000-0000-0000-00000000ad01','election_admin'),('00000000-0000-0000-0000-00000000ad02','auditor');
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status,is_eligible)
select ('00000000-0000-0000-0000-0000000008'||lpad(i::text,2,'0'))::uuid,'00000000-0000-0000-0000-0000000000a1'::uuid,
       case when i<=2 then ('00000000-0000-0000-0000-0000000003'||lpad((i+2)::text,2,'0'))::uuid end,
       'S'||i,'Student '||i,'00000000-0000-0000-0000-0000000000c1'::uuid,'active'::account_status, i<>4
from generate_series(1,4) i;
insert into election_positions(id,school_id,name) values
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','Head Boy'),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000a1','Head Girl'),
 ('00000000-0000-0000-0000-0000000000f3','00000000-0000-0000-0000-0000000000a1','Disabled One');
update election_positions set is_active=false where id='00000000-0000-0000-0000-0000000000f3';
insert into elections(id,school_id,name,start_at,end_at) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','Election One', now()-interval '1 hour', now()+interval '1 hour'),
 ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000a1','Election Two', now()+interval '1 day', now()+interval '2 days');
insert into election_position_links(election_id,position_id) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1');
insert into candidates(id,school_id,election_id,position_id,student_id,status) values
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-000000000803','approved');

-- dashboard_stats
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000302';
select pg_temp.expect_true('dashboard_stats: any admin sees correct counts',
  (select total_students=4 and eligible_voters=3 and total_candidates=1 and total_positions=2 and total_houses=2
          and active_elections=0 and completed_elections=0 and total_ballots=0 from dashboard_stats()));
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000303';
select pg_temp.expect_error($$select * from dashboard_stats()$$,'dashboard_stats: a student is refused','not_authorized');
reset role;
set role anon;
select pg_temp.expect_error($$select * from dashboard_stats()$$,'dashboard_stats: a visitor is refused','permission denied');
reset role;

-- replace_election_positions
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000302';
select pg_temp.expect_error($$select replace_election_positions('00000000-0000-0000-0000-0000000000e2', array['00000000-0000-0000-0000-0000000000f1']::uuid[])$$,
  'replace positions: auditor refused','not_authorized');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000301';
select replace_election_positions('00000000-0000-0000-0000-0000000000e2', array['00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000f1']::uuid[]);
select pg_temp.expect_true('replace positions: links created in the given order',
  (select array_agg(position_id order by sort_order) from election_position_links where election_id='00000000-0000-0000-0000-0000000000e2')
   = array['00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000f1']::uuid[]);
select replace_election_positions('00000000-0000-0000-0000-0000000000e2', array['00000000-0000-0000-0000-0000000000f1']::uuid[]);
select pg_temp.expect_true('replace positions: removed position unlinked', (select count(*) from election_position_links where election_id='00000000-0000-0000-0000-0000000000e2')=1);
select pg_temp.expect_error($$select replace_election_positions('00000000-0000-0000-0000-0000000000e2', array[]::uuid[])$$,'replace positions: empty list refused','no_active_positions');
select pg_temp.expect_error($$select replace_election_positions('00000000-0000-0000-0000-0000000000e2', array['00000000-0000-0000-0000-0000000000ff']::uuid[])$$,'replace positions: unknown position refused','position_not_available');
select pg_temp.expect_error($$select replace_election_positions('00000000-0000-0000-0000-0000000000e1', array['00000000-0000-0000-0000-0000000000f2']::uuid[])$$,
  'replace positions: cannot drop a position that has candidates','position_has_candidates');
reset role;

-- auto-close and locking once voting is open
update elections set status='upcoming' where id='00000000-0000-0000-0000-0000000000e1';
update elections set status='voting_open' where id='00000000-0000-0000-0000-0000000000e1';
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000301';
select pg_temp.expect_error($$select replace_election_positions('00000000-0000-0000-0000-0000000000e1', array['00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2']::uuid[])$$,
  'replace positions: refused once voting is open','positions_locked');
select pg_temp.expect_true('dashboard_stats: open election counts as active', (select active_elections=1 from dashboard_stats()));
select pg_temp.expect_error($$select close_expired_elections()$$,'close_expired_elections: not executable by app users','permission denied');
reset role;
select pg_temp.expect_true('close_expired_elections: leaves an in-window election open', close_expired_elections()=0 and (select status from elections where id='00000000-0000-0000-0000-0000000000e1')='voting_open');
alter table elections disable trigger elections_guard_trg;
update elections set end_at = now() - interval '1 minute' where id='00000000-0000-0000-0000-0000000000e1';
alter table elections enable trigger elections_guard_trg;
create temp table closed_count as select close_expired_elections() as n;
select pg_temp.expect_true('close_expired_elections: closes an expired election and logs it',
  (select n from closed_count)=1 and (select status from elections where id='00000000-0000-0000-0000-0000000000e1')='voting_closed'
  and exists (select 1 from election_audit_logs where election_id='00000000-0000-0000-0000-0000000000e1' and detail->>'automatic'='true'));
select pg_temp.expect_true('close_expired_elections: second run closes nothing', close_expired_elections()=0);

select name, case when ok then 'PASS' else 'FAIL' end as result, case when ok then '' else coalesce(info,'') end as info from t_results order by ok, name;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t_results;
