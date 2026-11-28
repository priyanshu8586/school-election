-- ai_log.sql — tests for migration 0010.
\set ON_ERROR_STOP off
create temp table t_results(name text, ok boolean, info text);
grant all on t_results to public;
create or replace function pg_temp.expect_error(p_sql text, p_name text, p_like text) returns void language plpgsql as $$
begin begin execute p_sql; insert into t_results values (p_name, false, 'no error raised');
  exception when others then insert into t_results values (p_name, sqlerrm like '%'||p_like||'%', sqlerrm); end; end $$;
create or replace function pg_temp.expect_true(p_name text, p_cond boolean) returns void language plpgsql as $$
begin insert into t_results values (p_name, coalesce(p_cond,false), null); end $$;

insert into schools(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','ai-school','AI School');
insert into classes(id,school_id,name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','C10');
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000501'),('00000000-0000-0000-0000-000000000502'),('00000000-0000-0000-0000-000000000503');
insert into admins(id,school_id,auth_user_id,full_name) values ('00000000-0000-0000-0000-00000000ad01','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000501','Admin');
insert into admin_roles(admin_id,role) values ('00000000-0000-0000-0000-00000000ad01','election_admin');
insert into students(id,school_id,auth_user_id,student_code,full_name,class_id,account_status)
 values ('00000000-0000-0000-0000-000000000901','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000502','S1','Student','00000000-0000-0000-0000-0000000000c1','active');

set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000502';
select log_ai_interaction('student_help','abcdef0123456789','what is my password?',false,10,20);
reset role;
select pg_temp.expect_true('student call logged as student with NO text stored', (select actor_kind='student' and prompt_text is null and tokens_in=10 from ai_interactions where feature='student_help'));

set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000501';
select log_ai_interaction('announcement_draft','0123456789abcdef','Draft a reminder',false,5,50);
reset role;
select pg_temp.expect_true('admin call keeps text', (select actor_kind='admin' and prompt_text='Draft a reminder' from ai_interactions where feature='announcement_draft'));

set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000503';
select pg_temp.expect_error($$select log_ai_interaction('x1','abcdef0123456789','t',false,1,1)$$,'unknown user refused','not_authorized');
reset role;
set role anon;
select pg_temp.expect_error($$select log_ai_interaction('x1','abcdef0123456789','t',false,1,1)$$,'visitor refused','permission denied');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000501';
select pg_temp.expect_error($$select log_ai_interaction('','abcdef0123456789','t',false,1,1)$$,'empty feature refused','invalid_ai_log');
select pg_temp.expect_error($$insert into ai_interactions(school_id,actor_kind,feature,prompt_hash) values ('00000000-0000-0000-0000-0000000000a1','admin','f','h')$$,'direct insert refused','permission denied');
select pg_temp.expect_error($$select purge_ai_interactions(30)$$,'authenticated cannot purge','permission denied');
reset role;

update ai_interactions set created_at = now() - interval '200 days' where feature='announcement_draft';
set role service_role;
select pg_temp.expect_true('purge clears only old admin text', purge_ai_interactions(90)=1);
reset role;
select pg_temp.expect_true('row kept, text gone', (select prompt_text is null and prompt_hash='0123456789abcdef' from ai_interactions where feature='announcement_draft'));

select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t_results;
select name, case when ok then 'PASS' else 'FAIL' end as result, info from t_results order by ok, name;
