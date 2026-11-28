-- 0011_function_privileges.sql
-- Found by database/tests/schema_privacy.sql: Supabase grants EXECUTE on new functions to
-- anon/authenticated by default, and earlier migrations only revoked from public/anon.
-- That left issue_voting_authorizations() (internal, called by transition_election) callable by
-- any signed-in user. Trigger functions were also callable-looking (they cannot run outside a trigger,
-- but there is no reason to expose them).
begin;

revoke execute on function issue_voting_authorizations(uuid) from public, anon, authenticated;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'pg_catalog.trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- Future functions start closed; each migration must grant explicitly (they already do).
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

commit;
