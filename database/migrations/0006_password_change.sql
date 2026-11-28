-- 0006_password_change.sql
-- Lets a signed-in student clear their own must_change_password flag after changing
-- their password. Students have no UPDATE policy on `students`, so this is the only
-- way the flag changes, and it can touch nothing else.
begin;

create or replace function complete_password_change() returns void
language plpgsql security definer set search_path = public as $$
declare v_student uuid := current_student_id();
begin
  if v_student is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  update students set must_change_password = false where id = v_student;
end $$;

revoke execute on function complete_password_change() from public, anon;
grant execute on function complete_password_change() to authenticated;

commit;
