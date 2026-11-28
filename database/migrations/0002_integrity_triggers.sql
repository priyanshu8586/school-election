-- 0002_integrity_triggers.sql
-- Identity helpers, integrity triggers, election status guard, append-only logs.
-- NOT YET EXECUTED against a database.

begin;

-- ------------------------------------------------------------------ identity helpers
-- All are SECURITY DEFINER so RLS policies can call them without recursion.

create or replace function current_admin_id() returns uuid
language sql stable security definer set search_path = public as $$
  select a.id from admins a where a.auth_user_id = auth.uid() and a.is_active
$$;

create or replace function current_student_id() returns uuid
language sql stable security definer set search_path = public as $$
  select s.id from students s
  where s.auth_user_id = auth.uid() and s.account_status = 'active'
$$;

-- School of the signed-in admin or student (null for visitors).
create or replace function current_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select a.school_id from admins a where a.auth_user_id = auth.uid() and a.is_active),
    (select s.school_id from students s where s.auth_user_id = auth.uid() and s.account_status = 'active')
  )
$$;

-- True when the caller is an active admin of the school holding one of the roles
-- (super_admin always qualifies). Pass null roles to mean "any admin of the school".
create or replace function has_admin_role(p_school uuid, p_roles admin_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from admins a
    where a.auth_user_id = auth.uid()
      and a.is_active
      and a.school_id = p_school
      and (
        p_roles is null
        or exists (
          select 1 from admin_roles r
          where r.admin_id = a.id
            and (r.role = 'super_admin' or r.role = any (p_roles))
        )
      )
  )
$$;

-- ------------------------------------------------------------------ candidates
create or replace function candidates_integrity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_election elections%rowtype;
  v_position election_positions%rowtype;
  v_count    int;
begin
  select * into v_election from elections where id = new.election_id;
  select * into v_position from election_positions where id = new.position_id;

  -- same-school consistency
  if v_election.school_id is distinct from new.school_id
     or v_position.school_id is distinct from new.school_id
     or not exists (select 1 from students s where s.id = new.student_id and s.school_id = new.school_id) then
    raise exception 'candidate_school_mismatch' using errcode = '23514';
  end if;

  -- position must be part of the election
  if not exists (select 1 from election_position_links l
                 where l.election_id = new.election_id and l.position_id = new.position_id) then
    raise exception 'position_not_in_election' using errcode = '23514';
  end if;

  -- house rule: positions flagged requires_house need a house (foreign key, same school)
  if v_position.requires_house and new.house_id is null then
    raise exception 'house_required_for_position' using errcode = '23514';
  end if;
  if new.house_id is not null
     and not exists (select 1 from houses h where h.id = new.house_id and h.school_id = new.school_id) then
    raise exception 'house_school_mismatch' using errcode = '23514';
  end if;

  -- candidate limit (rejected / withdrawn applications do not count)
  if tg_op = 'INSERT' and v_position.max_candidates is not null then
    select count(*) into v_count from candidates c
    where c.election_id = new.election_id and c.position_id = new.position_id
      and c.status in ('pending', 'approved');
    if v_count >= v_position.max_candidates then
      raise exception 'candidate_limit_reached' using errcode = '23514';
    end if;
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger candidates_integrity_trg
  before insert or update on candidates
  for each row execute function candidates_integrity();

-- No candidate changes once voting has started.
create or replace function candidates_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_election_id uuid := case when tg_op = 'DELETE' then old.election_id else new.election_id end;
  v_status election_status;
begin
  select status into v_status from elections where id = v_election_id;
  if v_status in ('voting_open', 'voting_closed', 'results_published', 'archived') then
    raise exception 'candidates_locked_after_voting_starts' using errcode = '55006';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger candidates_lock_trg
  before insert or update or delete on candidates
  for each row execute function candidates_lock();

-- Application trail: every insert or status change is recorded.
create or replace function candidates_application_trail() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into candidate_applications (candidate_id, status, reviewed_by)
    values (new.id, new.status, current_admin_id());
  end if;
  return null;
end $$;

create trigger candidates_application_trail_trg
  after insert or update on candidates
  for each row execute function candidates_application_trail();

-- ------------------------------------------------------------------ houses / positions delete guards
create or replace function houses_block_delete_in_use() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from candidates c join elections e on e.id = c.election_id
    where c.house_id = old.id and e.status not in ('draft', 'upcoming')
  ) then
    raise exception 'house_in_use_by_active_election: deactivate it instead' using errcode = '23503';
  end if;
  return old;
end $$;

create trigger houses_block_delete_trg
  before delete on houses
  for each row execute function houses_block_delete_in_use();

create or replace function positions_block_delete_in_use() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from election_position_links l join elections e on e.id = l.election_id
    where l.position_id = old.id and e.status not in ('draft', 'upcoming')
  ) then
    raise exception 'position_in_use_by_active_election: disable it instead' using errcode = '23503';
  end if;
  return old;
end $$;

create trigger positions_block_delete_trg
  before delete on election_positions
  for each row execute function positions_block_delete_in_use();

-- ------------------------------------------------------------------ position links locked after start
create or replace function links_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_election_id uuid := case when tg_op = 'DELETE' then old.election_id else new.election_id end;
  v_status election_status;
begin
  select status into v_status from elections where id = v_election_id;
  if v_status in ('voting_open', 'voting_closed', 'results_published', 'archived') then
    raise exception 'positions_locked_after_voting_starts' using errcode = '55006';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger links_lock_trg
  before insert or update or delete on election_position_links
  for each row execute function links_lock();

-- ------------------------------------------------------------------ elections guards
-- 1) Status transitions: only these pairs are legal.
-- 2) Entering voting_open is only possible inside the scheduled window.
-- 3) After voting starts, nothing but status and results_visible may change.
create or replace function elections_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.school_id is distinct from old.school_id then
    raise exception 'school_immutable' using errcode = '23514';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft'              and new.status = 'upcoming') or
      (old.status = 'upcoming'           and new.status in ('draft', 'registration_open', 'voting_open')) or
      (old.status = 'registration_open'  and new.status in ('upcoming', 'voting_open')) or
      (old.status = 'voting_open'        and new.status = 'voting_closed') or
      (old.status = 'voting_closed'      and new.status in ('results_published', 'archived')) or
      (old.status = 'results_published'  and new.status in ('voting_closed', 'archived'))
    ) then
      raise exception 'illegal_status_transition % -> %', old.status, new.status using errcode = '23514';
    end if;

    if new.status = 'voting_open' and not (now() >= new.start_at and now() < new.end_at) then
      raise exception 'outside_scheduled_voting_window' using errcode = '55006';
    end if;
  end if;

  if old.status in ('voting_open', 'voting_closed', 'results_published', 'archived')
     and (to_jsonb(new) - 'status' - 'results_visible')
         is distinct from (to_jsonb(old) - 'status' - 'results_visible') then
    raise exception 'election_locked_after_voting_starts' using errcode = '55006';
  end if;

  return new;
end $$;

create trigger elections_guard_trg
  before update on elections
  for each row execute function elections_guard();

-- Elections that have started cannot be deleted.
create or replace function elections_block_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status not in ('draft', 'upcoming') then
    raise exception 'election_cannot_be_deleted: archive it instead' using errcode = '23503';
  end if;
  return old;
end $$;

create trigger elections_block_delete_trg
  before delete on elections
  for each row execute function elections_block_delete();

-- ------------------------------------------------------------------ append-only tables
create or replace function forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception '% on % is not allowed (append-only)', tg_op, tg_table_name using errcode = '55000';
end $$;

create trigger election_audit_logs_immutable
  before update or delete on election_audit_logs
  for each row execute function forbid_change();

create trigger admin_activity_logs_immutable
  before update or delete on admin_activity_logs
  for each row execute function forbid_change();

-- Ballots can be inserted by cast_vote only and never altered or removed.
create trigger anonymous_ballots_immutable
  before update or delete on anonymous_ballots
  for each row execute function forbid_change();

create trigger ballot_selections_immutable
  before update or delete on ballot_selections
  for each row execute function forbid_change();

commit;
