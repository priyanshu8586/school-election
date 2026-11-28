-- 0007_credentials_storage.sql
-- 1) prepare_password_reset: lets a credential_manager mark a student for a forced password
--    change. Returns the student's auth user id so the server can set a new temporary
--    password with the service role. Credential managers have no UPDATE on `students`.
-- 2) Public storage bucket for candidate photos, house logos, position icons, banners.
--    Writes happen only from the server (service role); there are no storage policies for
--    anon/authenticated. Object names are random UUIDs.
begin;

create or replace function prepare_password_reset(p_student uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_row students%rowtype;
begin
  select * into v_row from students where id = p_student;
  if not found then
    raise exception 'student_not_found' using errcode = 'P0002';
  end if;
  if not has_admin_role(v_row.school_id, array['credential_manager']::admin_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if v_row.auth_user_id is null then
    raise exception 'student_has_no_login' using errcode = '23514';
  end if;
  update students set must_change_password = true where id = p_student;
  perform log_admin_activity('student_password_reset', 'student', p_student, '{}'::jsonb);
  return v_row.auth_user_id;
end $$;

revoke execute on function prepare_password_reset(uuid) from public, anon;
grant execute on function prepare_password_reset(uuid) to authenticated;

-- A student's section must belong to the student's class (the composite FK only checks the school).
create or replace function students_section_matches_class() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.section_id is not null
     and not exists (select 1 from sections s where s.id = new.section_id and s.class_id = new.class_id) then
    raise exception 'section_not_in_class' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger students_section_matches_class_trg
  before insert or update of class_id, section_id on students
  for each row execute function students_section_matches_class();

-- Storage bucket (only where Supabase Storage exists; skipped on plain PostgreSQL).
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage')
     and exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('election-assets', 'election-assets', true, 2097152, array['image/webp'])
    on conflict (id) do update
      set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];
  end if;
end $$;

commit;
