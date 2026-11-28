-- 0003_voting_functions.sql
-- Election transitions, one-time voting authorizations, cast_vote, tallies, stats.
-- NOT YET EXECUTED against a database.

begin;

-- ------------------------------------------------------------------ logging helpers
create or replace function log_admin_activity(
  p_action text, p_entity_type text default null, p_entity_id uuid default null,
  p_detail jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin admins%rowtype;
begin
  select * into v_admin from admins where auth_user_id = auth.uid() and is_active;
  if not found then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  insert into admin_activity_logs (school_id, admin_id, action, entity_type, entity_id, detail)
  values (v_admin.school_id, v_admin.id, p_action, p_entity_type, p_entity_id, coalesce(p_detail, '{}'::jsonb));
end $$;

-- ------------------------------------------------------------------ issue authorizations (internal)
-- Creates eligibility and one single-use authorization per (position, student).
-- Called only from transition_election when voting opens.
create or replace function issue_voting_authorizations(p_election uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into voter_eligibility (election_id, student_id)
  select e.id, s.id
  from elections e
  join students s on s.school_id = e.school_id
  where e.id = p_election
    and s.account_status = 'active'
    and s.is_eligible
    and (cardinality(e.eligible_class_ids) = 0 or s.class_id = any (e.eligible_class_ids))
    and (cardinality(e.eligible_section_ids) = 0 or s.section_id = any (e.eligible_section_ids))
  on conflict do nothing;

  insert into voting_authorizations (election_id, position_id, student_id)
  select p_election, l.position_id, v.student_id
  from election_position_links l
  join election_positions p on p.id = l.position_id and p.is_active
  join voter_eligibility v on v.election_id = l.election_id
  join students s on s.id = v.student_id
  where l.election_id = p_election
    and (cardinality(p.eligible_class_ids) = 0 or s.class_id = any (p.eligible_class_ids))
  on conflict do nothing;
end $$;

-- ------------------------------------------------------------------ election transitions
create or replace function transition_election(p_election uuid, p_to election_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_el      elections%rowtype;
  v_admin   uuid;
  v_visible boolean;
  v_missing int;
begin
  select * into v_el from elections where id = p_election for update;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;

  -- publishing or un-publishing results needs results_manager; everything else election_admin
  if p_to = 'results_published' or v_el.status = 'results_published' then
    if not has_admin_role(v_el.school_id, array['results_manager']::admin_role[]) then
      raise exception 'not_authorized' using errcode = '42501';
    end if;
  elsif not has_admin_role(v_el.school_id, array['election_admin']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  v_admin := current_admin_id();

  if p_to = 'voting_open' then
    if not exists (select 1 from election_position_links l
                   join election_positions p on p.id = l.position_id and p.is_active
                   where l.election_id = p_election) then
      raise exception 'no_active_positions_in_election' using errcode = '23514';
    end if;
    select count(*) into v_missing
    from election_position_links l
    join election_positions p on p.id = l.position_id and p.is_active
    where l.election_id = p_election
      and not exists (select 1 from candidates c
                      where c.election_id = p_election and c.position_id = l.position_id
                        and c.status = 'approved');
    if v_missing > 0 then
      raise exception 'positions_without_approved_candidates: %', v_missing using errcode = '23514';
    end if;
  end if;

  v_visible := v_el.results_visible;

  if p_to = 'results_published' then
    select count(*) into v_missing
    from election_position_links l
    join election_positions p on p.id = l.position_id and p.is_active
    where l.election_id = p_election
      and not exists (select 1 from election_results r
                      where r.election_id = p_election and r.position_id = l.position_id);
    if v_missing > 0 then
      raise exception 'results_not_finalized' using errcode = '23514';
    end if;
    if exists (select 1 from election_results r where r.election_id = p_election and r.needs_review) then
      raise exception 'unresolved_ties_need_review' using errcode = '23514';
    end if;
    v_visible := true;
  elsif v_el.status = 'results_published' then
    v_visible := false;
  end if;

  -- trigger elections_guard validates the pair and the voting window
  update elections set status = p_to, results_visible = v_visible where id = p_election;

  if p_to = 'voting_open' then
    perform issue_voting_authorizations(p_election);
  elsif p_to = 'results_published' then
    update election_results set published = true where election_id = p_election;
  elsif v_el.status = 'results_published' then
    update election_results set published = false where election_id = p_election;
  end if;

  insert into election_audit_logs (school_id, election_id, actor_admin, action, detail)
  values (v_el.school_id, p_election, v_admin, 'status_transition',
          jsonb_build_object('from', v_el.status, 'to', p_to));
end $$;

-- ------------------------------------------------------------------ student helpers
-- Which positions has the signed-in student already voted in? (Never returns choices.)
create or replace function my_vote_status(p_election uuid)
returns table (position_id uuid, voted boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_student uuid := current_student_id();
begin
  if v_student is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return query
    select a.position_id, a.consumed
    from voting_authorizations a
    where a.election_id = p_election and a.student_id = v_student;
end $$;

-- ------------------------------------------------------------------ cast_vote
-- The only code path that writes ballots. Student identity comes from auth.uid().
-- One transaction: lock authorization, validate, consume, insert anonymous ballot.
create or replace function cast_vote(p_election uuid, p_position uuid, p_candidate_ids uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_student  uuid := current_student_id();
  v_el       elections%rowtype;
  v_pos      election_positions%rowtype;
  v_auth     voting_authorizations%rowtype;
  v_ids      uuid[];
  v_valid    int;
  v_ballot   uuid;
begin
  if v_student is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select * into v_el from elections where id = p_election;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if v_el.status <> 'voting_open' or now() < v_el.start_at or now() >= v_el.end_at then
    raise exception 'voting_not_open' using errcode = '55006';
  end if;

  select p.* into v_pos
  from election_positions p
  join election_position_links l on l.position_id = p.id and l.election_id = p_election
  where p.id = p_position and p.is_active;
  if not found then
    raise exception 'position_not_available' using errcode = '23514';
  end if;

  -- Lock this student's authorization for this position.
  select * into v_auth
  from voting_authorizations
  where election_id = p_election and position_id = p_position and student_id = v_student
  for update;
  if not found then
    raise exception 'not_eligible_for_position' using errcode = '42501';
  end if;
  if v_auth.consumed then
    raise exception 'already_voted' using errcode = '23505';
  end if;

  if p_candidate_ids is null or cardinality(p_candidate_ids) = 0 then
    raise exception 'no_candidate_selected' using errcode = '22023';
  end if;
  select array_agg(distinct x) into v_ids from unnest(p_candidate_ids) as x;
  if cardinality(v_ids) <> cardinality(p_candidate_ids)
     or cardinality(v_ids) > v_pos.max_votes_per_voter then
    raise exception 'invalid_selection_count' using errcode = '22023';
  end if;

  select count(*) into v_valid
  from candidates c
  where c.id = any (v_ids)
    and c.election_id = p_election
    and c.position_id = p_position
    and c.status = 'approved';
  if v_valid <> cardinality(v_ids) then
    raise exception 'invalid_candidate' using errcode = '22023';
  end if;

  update voting_authorizations
     set consumed = true, consumed_on = current_date
   where id = v_auth.id;

  -- Choice side: nothing here references the student or the authorization.
  insert into anonymous_ballots (election_id, position_id, cast_hour)
  values (p_election, p_position, date_trunc('hour', now()))
  returning id into v_ballot;

  insert into ballot_selections (ballot_id, election_id, position_id, candidate_id)
  select v_ballot, p_election, p_position, x from unnest(v_ids) as x;
end $$;

-- ------------------------------------------------------------------ tally
-- Counts come only from ballot_selections. Refused while voting is still open so
-- nobody can watch live totals. Winners follow the position's winner_count and tie_rule.
create or replace function tally_position(p_election uuid, p_position uuid)
returns table (r_candidate_id uuid, r_votes bigint, r_rank int, r_is_winner boolean, r_needs_review boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_el  elections%rowtype;
  v_pos election_positions%rowtype;
begin
  select * into v_el from elections where id = p_election;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, array['results_manager']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if v_el.status not in ('voting_closed', 'results_published', 'archived') then
    raise exception 'tally_unavailable_until_voting_closes' using errcode = '55006';
  end if;
  select * into v_pos from election_positions where id = p_position;
  if not found then
    raise exception 'position_not_found' using errcode = 'P0002';
  end if;

  return query
  with counts as (
    select c.id as cid, count(bs.id) as votes
    from candidates c
    left join ballot_selections bs on bs.candidate_id = c.id
    where c.election_id = p_election and c.position_id = p_position and c.status = 'approved'
    group by c.id
  ),
  ordered as (
    select cid, votes,
           rank() over (order by votes desc) as rnk,
           row_number() over (order by votes desc, cid) as rn
    from counts
  ),
  cutoff as (
    select o.votes as cut_votes
    from ordered o
    where o.rn = least(v_pos.winner_count, (select count(*) from ordered))
  ),
  grp as (
    select (select cut_votes from cutoff) as cut_votes,
           count(*) filter (where o.votes > (select cut_votes from cutoff)) as above,
           count(*) filter (where o.votes = (select cut_votes from cutoff)) as tied
    from ordered o
  )
  select o.cid, o.votes, o.rnk::int,
         (o.votes > g.cut_votes)
           or (o.votes = g.cut_votes and (g.above + g.tied <= v_pos.winner_count or v_pos.tie_rule = 'tie_all_win')),
         (o.votes = g.cut_votes and g.above + g.tied > v_pos.winner_count and v_pos.tie_rule <> 'tie_all_win')
  from ordered o cross join grp g
  order by o.rnk, o.cid;
end $$;

-- Writes tallies into election_results (unpublished). Re-runnable until results are published.
create or replace function finalize_results(p_election uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_el elections%rowtype;
  v_pos uuid;
begin
  select * into v_el from elections where id = p_election for update;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, array['results_manager']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if v_el.status <> 'voting_closed' then
    raise exception 'results_can_only_be_finalized_when_voting_closed' using errcode = '55006';
  end if;

  delete from election_results where election_id = p_election;

  for v_pos in
    select l.position_id from election_position_links l
    join election_positions p on p.id = l.position_id and p.is_active
    where l.election_id = p_election
  loop
    insert into election_results (election_id, position_id, candidate_id, vote_count, rank, is_winner, needs_review)
    select p_election, v_pos, t.r_candidate_id, t.r_votes, t.r_rank, t.r_is_winner, t.r_needs_review
    from tally_position(p_election, v_pos) t;
  end loop;

  insert into election_audit_logs (school_id, election_id, actor_admin, action, detail)
  values (v_el.school_id, p_election, current_admin_id(), 'results_finalized', '{}'::jsonb);
end $$;

-- ------------------------------------------------------------------ aggregate statistics (no choices)
create or replace function participation_stats(p_election uuid)
returns table (dimension text, key_id uuid, label text, eligible bigint, voted bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_el elections%rowtype;
begin
  select * into v_el from elections where id = p_election;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, null) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  return query
    -- overall: students who finished at least one position vs. all eligible
    select 'overall'::text, null::uuid, 'All students'::text,
           (select count(*) from voter_eligibility ve where ve.election_id = p_election),
           (select count(distinct a.student_id) from voting_authorizations a
             where a.election_id = p_election and a.consumed)
    union all
    select 'position', p.id, p.name,
           count(*), count(*) filter (where a.consumed)
    from voting_authorizations a
    join election_positions p on p.id = a.position_id
    where a.election_id = p_election
    group by p.id, p.name
    union all
    select 'class', c.id, c.name,
           count(distinct ve.student_id),
           count(distinct a.student_id) filter (where a.consumed)
    from voter_eligibility ve
    join students s on s.id = ve.student_id
    join classes c on c.id = s.class_id
    left join voting_authorizations a on a.election_id = ve.election_id and a.student_id = ve.student_id
    where ve.election_id = p_election
    group by c.id, c.name
    union all
    select 'section', sec.id, c.name || ' ' || sec.name,
           count(distinct ve.student_id),
           count(distinct a.student_id) filter (where a.consumed)
    from voter_eligibility ve
    join students s on s.id = ve.student_id
    join sections sec on sec.id = s.section_id
    join classes c on c.id = sec.class_id
    left join voting_authorizations a on a.election_id = ve.election_id and a.student_id = ve.student_id
    where ve.election_id = p_election
    group by sec.id, c.name, sec.name;
end $$;

create or replace function ballots_by_hour(p_election uuid)
returns table (hour_bucket timestamptz, ballots bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_el elections%rowtype;
begin
  select * into v_el from elections where id = p_election;
  if not found then
    raise exception 'election_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_el.school_id, null) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return query
    select b.cast_hour, count(*)
    from anonymous_ballots b
    where b.election_id = p_election
    group by b.cast_hour
    order by b.cast_hour;
end $$;

-- ------------------------------------------------------------------ execution privileges
revoke execute on all functions in schema public from public, anon;

grant execute on function
  current_admin_id(), current_student_id(), current_school_id(),
  has_admin_role(uuid, admin_role[])
to anon, authenticated;

grant execute on function
  log_admin_activity(text, text, uuid, jsonb),
  transition_election(uuid, election_status),
  my_vote_status(uuid),
  cast_vote(uuid, uuid, uuid[]),
  tally_position(uuid, uuid),
  finalize_results(uuid),
  participation_stats(uuid),
  ballots_by_hour(uuid)
to authenticated;

-- issue_voting_authorizations and trigger functions stay non-executable by app roles.

commit;
