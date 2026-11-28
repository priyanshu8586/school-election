-- 0009_results_ties.sql
-- Results review for admins: names + tallies in one place, and the two ways a tie is settled.
--  results_overview(): finalized rows with candidate/position names (results_manager, auditor).
--  resolve_tie(): a results manager records the winner(s) of a tied position with a reason (logged).
--  draw_tie(): random draw, only for positions whose tie rule is 'seeded_draw' (logged).
-- A tie never resolves itself unless the position's rule is tie_all_win. Publishing stays blocked while any tie is open.
-- Re-running finalize_results() recomputes tallies and therefore clears recorded tie decisions
-- (they remain in election_audit_logs).
begin;

create or replace function results_overview(p_election uuid)
returns table (
  position_id uuid, position_name text, winner_count int, tie_rule tie_rule,
  candidate_id uuid, candidate_name text, class_name text, house_name text,
  vote_count int, rank int, is_winner boolean, needs_review boolean, published boolean
)
language plpgsql stable security definer set search_path = public as $$
declare v_el elections%rowtype;
begin
  select * into v_el from elections where id = p_election;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, array['results_manager', 'auditor']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if v_el.status not in ('voting_closed', 'results_published', 'archived') then
    raise exception 'tally_unavailable_until_voting_closes' using errcode = '55006';
  end if;
  return query
    select p.id, p.name, p.winner_count, p.tie_rule, c.id, s.full_name, cl.name, h.name,
           r.vote_count, r.rank, r.is_winner, r.needs_review, r.published
    from election_results r
    join election_positions p on p.id = r.position_id
    join candidates c on c.id = r.candidate_id
    join students s on s.id = c.student_id
    join classes cl on cl.id = s.class_id
    left join houses h on h.id = c.house_id
    left join election_position_links l on l.election_id = r.election_id and l.position_id = r.position_id
    where r.election_id = p_election
    order by coalesce(l.sort_order, 0), p.name, r.rank, s.full_name;
end $$;

create or replace function resolve_tie(p_election uuid, p_position uuid, p_winners uuid[], p_method text, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_el elections%rowtype;
  v_pos election_positions%rowtype;
  v_slots int;
  v_tied uuid[];
begin
  select * into v_el from elections where id = p_election for update;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, array['results_manager']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if v_el.status <> 'voting_closed' then
    raise exception 'ties_can_only_be_resolved_when_voting_closed' using errcode = '55006';
  end if;
  if p_method not in ('manual_decision', 'runoff', 'seeded_draw') then
    raise exception 'invalid_tie_method' using errcode = '22023';
  end if;
  if p_method <> 'seeded_draw' and length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'tie_resolution_needs_a_reason' using errcode = '22023';
  end if;
  select * into v_pos from election_positions where id = p_position;
  if not found then
    raise exception 'position_not_found' using errcode = 'P0002';
  end if;

  select array_agg(candidate_id) into v_tied
  from election_results where election_id = p_election and position_id = p_position and needs_review;
  if v_tied is null then
    raise exception 'no_tie_to_resolve' using errcode = '23514';
  end if;
  select v_pos.winner_count - count(*) into v_slots
  from election_results where election_id = p_election and position_id = p_position and is_winner and not needs_review;

  if p_winners is null
     or cardinality(p_winners) <> v_slots
     or (select count(distinct w) from unnest(p_winners) w) <> cardinality(p_winners)
     or not (p_winners <@ v_tied) then
    raise exception 'invalid_tie_resolution: choose exactly % of the tied candidates', v_slots using errcode = '22023';
  end if;

  update election_results
     set is_winner = (candidate_id = any (p_winners)), needs_review = false
   where election_id = p_election and position_id = p_position and candidate_id = any (v_tied);

  insert into election_audit_logs (school_id, election_id, actor_admin, action, detail)
  values (v_el.school_id, p_election, current_admin_id(), 'tie_resolved',
          jsonb_build_object('position_id', p_position, 'method', p_method, 'winners', to_jsonb(p_winners),
                             'tied', to_jsonb(v_tied), 'note', nullif(trim(coalesce(p_note, '')), '')));
end $$;

create or replace function draw_tie(p_election uuid, p_position uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_rule tie_rule;
  v_slots int;
  v_winners uuid[];
begin
  select p.tie_rule, p.winner_count into v_rule, v_slots from election_positions p where p.id = p_position;
  if not found then
    raise exception 'position_not_found' using errcode = 'P0002';
  end if;
  if v_rule <> 'seeded_draw' then
    raise exception 'position_does_not_use_a_draw' using errcode = '23514';
  end if;
  select v_slots - count(*) into v_slots
  from election_results where election_id = p_election and position_id = p_position and is_winner and not needs_review;
  -- gen_random_uuid() is backed by the database's cryptographic random source
  select array_agg(candidate_id) into v_winners from (
    select candidate_id from election_results
    where election_id = p_election and position_id = p_position and needs_review
    order by gen_random_uuid() limit greatest(v_slots, 0)
  ) d;
  perform resolve_tie(p_election, p_position, v_winners, 'seeded_draw', 'Random draw run by the system');
end $$;

revoke execute on function results_overview(uuid), resolve_tie(uuid, uuid, uuid[], text, text), draw_tie(uuid, uuid) from public, anon;
grant execute on function results_overview(uuid), resolve_tie(uuid, uuid, uuid[], text, text), draw_tie(uuid, uuid) to authenticated;

commit;
