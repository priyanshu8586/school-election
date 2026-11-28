-- schema_privacy_editor.sql: same checks as schema_privacy.sql without the psql-only line, for the Supabase SQL Editor.
create temp table t_results(name text, ok boolean, info text);
create or replace function pg_temp.expect_true(p_name text, p_cond boolean, p_info text default null) returns void language plpgsql as $$
begin insert into t_results values (p_name, coalesce(p_cond,false), p_info); end $$;

select pg_temp.expect_true('RLS is enabled on every public table',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity),
  (select string_agg(c.relname, ',') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity));

select pg_temp.expect_true('ballot tables have no identity-like columns',
  not exists (select 1 from information_schema.columns where table_schema='public' and table_name in ('anonymous_ballots','ballot_selections')
              and (column_name ~* '(student|user|voter|auth|ip|session|device|email|admin|created_by)')),
  (select string_agg(table_name||'.'||column_name, ',') from information_schema.columns where table_schema='public' and table_name in ('anonymous_ballots','ballot_selections')));

select pg_temp.expect_true('voting tables are not directly reachable by anon or authenticated',
  not exists (select 1 from unnest(array['anonymous_ballots','ballot_selections','voting_authorizations','voter_eligibility']) t,
                         unnest(array['anon','authenticated']) r, unnest(array['select','insert','update','delete']) p
              where has_table_privilege(r, 'public.'||t, p)));

select pg_temp.expect_true('app roles cannot write results, logs or AI records directly',
  not exists (select 1 from unnest(array['election_results','election_audit_logs','admin_activity_logs','ai_interactions']) t,
                         unnest(array['anon','authenticated']) r, unnest(array['insert','update','delete']) p
              where has_table_privilege(r, 'public.'||t, p)));

select pg_temp.expect_true('anon cannot read students, admins or candidates tables',
  not exists (select 1 from unnest(array['students','admins','admin_roles','candidates','candidate_applications','voting_authorizations']) t
              where has_table_privilege('anon', 'public.'||t, 'select')));

select pg_temp.expect_true('election status and results_visible cannot be updated directly',
  not has_column_privilege('authenticated','public.elections','status','update')
  and not has_column_privilege('authenticated','public.elections','results_visible','update'));

select pg_temp.expect_true('every SECURITY DEFINER function pins search_path',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef
              and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')),
  (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef
              and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')));

select pg_temp.expect_true('anon can execute no state-changing or tally function',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
              where n.nspname='public' and p.proname in ('cast_vote','tally_position','finalize_results','transition_election','resolve_tie','draw_tie',
                'results_overview','participation_stats','ballots_by_hour','dashboard_stats','log_ai_interaction','issue_voting_authorizations','close_expired_elections','purge_ai_interactions')
              and has_function_privilege('anon', p.oid, 'execute')));

select pg_temp.expect_true('authenticated cannot execute internal or service-only functions',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
              where n.nspname='public' and p.proname in ('issue_voting_authorizations','close_expired_elections','purge_ai_interactions')
              and has_function_privilege('authenticated', p.oid, 'execute')));

select pg_temp.expect_true('trigger functions are not executable by app roles',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
              where n.nspname='public' and p.prorettype='pg_catalog.trigger'::regtype
              and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));

select pg_temp.expect_true('anonymous_ballots stores time only to the hour',
  exists (select 1 from information_schema.columns where table_name='anonymous_ballots' and column_name ~* 'hour|bucket'),
  (select string_agg(column_name,',') from information_schema.columns where table_name='anonymous_ballots'));

select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t_results;
select name, case when ok then 'PASS' else 'FAIL' end as result, info from t_results order by ok, name;
