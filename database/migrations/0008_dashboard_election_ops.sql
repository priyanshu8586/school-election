-- 0008_dashboard_election_ops.sql
-- 1) dashboard_stats(): school-wide counts for the admin dashboard. Counts only; no choices.
-- 2) replace_election_positions(): atomically swap an election's positions (draft/upcoming/registration only).
-- 3) close_expired_elections(): closes elections whose end time has passed. For a scheduled job
--    (service role only); regular users cannot execute it.
begin;

create or replace function dashboard_stats()
returns table (
  total_students bigint, eligible_voters bigint, total_candidates bigint, total_positions bigint,
  total_houses bigint, active_elections bigint, completed_elections bigint, total_ballots bigint
)
language plpgsql stable security definer set search_path = public as $$
declare v_school uuid;
begin
  select a.school_id into v_school from admins a where a.auth_user_id = auth.uid() and a.is_active;
  if v_school is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return query select
    (select count(*) from students s where s.school_id = v_school),
    (select count(*) from students s where s.school_id = v_school and s.is_eligible and s.account_status = 'active'),
    (select count(*) from candidates c where c.school_id = v_school and c.status = 'approved'),
    (select count(*) from election_positions p where p.school_id = v_school and p.is_active),
    (select count(*) from houses h where h.school_id = v_school and h.is_active),
    (select count(*) from elections e where e.school_id = v_school and e.status in ('registration_open', 'voting_open')),
    (select count(*) from elections e where e.school_id = v_school and e.status in ('voting_closed', 'results_published', 'archived')),
    (select count(*) from anonymous_ballots b join elections e on e.id = b.election_id where e.school_id = v_school);
end $$;

create or replace function replace_election_positions(p_election uuid, p_positions uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_el elections%rowtype;
begin
  select * into v_el from elections where id = p_election for update;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, array['election_admin']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if v_el.status in ('voting_open', 'voting_closed', 'results_published', 'archived') then
    raise exception 'positions_locked_after_voting_starts' using errcode = '55006';
  end if;
  if p_positions is null or cardinality(p_positions) = 0 then
    raise exception 'no_active_positions_in_election' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(p_positions) x
             where not exists (select 1 from election_positions p where p.id = x and p.school_id = v_el.school_id)) then
    raise exception 'position_not_available' using errcode = '23514';
  end if;
  -- candidates of positions being removed would be orphaned: refuse instead of cascading
  if exists (select 1 from candidates c where c.election_id = p_election and not (c.position_id = any (p_positions))) then
    raise exception 'position_has_candidates: remove its candidates first' using errcode = '23503';
  end if;
  delete from election_position_links where election_id = p_election and not (position_id = any (p_positions));
  insert into election_position_links (election_id, position_id, sort_order)
  select p_election, x, ord - 1 from unnest(p_positions) with ordinality as t(x, ord)
  on conflict (election_id, position_id) do update set sort_order = excluded.sort_order;
  insert into election_audit_logs (school_id, election_id, actor_admin, action, detail)
  values (v_el.school_id, p_election, current_admin_id(), 'positions_replaced', jsonb_build_object('count', cardinality(p_positions)));
end $$;

create or replace function close_expired_elections() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, school_id from elections where status = 'voting_open' and end_at <= now() for update
  loop
    update elections set status = 'voting_closed' where id = r.id;
    insert into election_audit_logs (school_id, election_id, actor_admin, action, detail)
    values (r.school_id, r.id, null, 'status_transition', jsonb_build_object('from', 'voting_open', 'to', 'voting_closed', 'automatic', true));
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function dashboard_stats(), replace_election_positions(uuid, uuid[]), close_expired_elections() from public, anon;
grant execute on function dashboard_stats(), replace_election_positions(uuid, uuid[]) to authenticated;
revoke execute on function close_expired_elections() from authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function close_expired_elections() to service_role;
  end if;
end $$;

commit;
