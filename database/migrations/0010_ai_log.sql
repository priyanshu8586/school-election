-- 0010_ai_log.sql
-- Records AI assistant use without letting app roles write the table directly.
--  log_ai_interaction(): the signed-in admin or student logs one call. The actor and school come from the
--    session, never from arguments. Message text is stored for admin features only; student text never is.
--  purge_ai_interactions(): retention job (service role only). Clears stored admin text older than N days
--    but keeps the row (hash, feature, refused flag, token counts).
begin;

create or replace function log_ai_interaction(
  p_feature text, p_prompt_hash text, p_prompt_text text, p_refused boolean, p_tokens_in int, p_tokens_out int
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_admin   uuid := current_admin_id();
  v_student uuid := current_student_id();
  v_school  uuid := current_school_id();
begin
  if v_school is null or (v_admin is null and v_student is null) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if length(coalesce(p_feature, '')) not between 1 and 60 or length(coalesce(p_prompt_hash, '')) not between 8 and 128 then
    raise exception 'invalid_ai_log' using errcode = '22023';
  end if;
  insert into ai_interactions (school_id, actor_kind, feature, prompt_hash, prompt_text, refused, tokens_in, tokens_out)
  values (v_school,
          case when v_admin is not null then 'admin' else 'student' end,
          p_feature, p_prompt_hash,
          case when v_admin is not null then left(p_prompt_text, 2000) else null end,
          coalesce(p_refused, false), greatest(p_tokens_in, 0), greatest(p_tokens_out, 0));
end $$;

create or replace function purge_ai_interactions(p_days int default 90) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update ai_interactions set prompt_text = null
   where prompt_text is not null and created_at < now() - make_interval(days => greatest(p_days, 1));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke execute on function log_ai_interaction(text, text, text, boolean, int, int), purge_ai_interactions(int) from public, anon;
grant execute on function log_ai_interaction(text, text, text, boolean, int, int) to authenticated;
revoke execute on function purge_ai_interactions(int) from authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function purge_ai_interactions(int) to service_role;
  end if;
end $$;

commit;
