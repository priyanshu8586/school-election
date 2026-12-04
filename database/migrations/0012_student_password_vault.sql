-- 0012_student_password_vault.sql
-- Admin-visible student passwords. The password is stored ENCRYPTED (AES-256-GCM, done by the
-- server) in its own table. RLS is on with no policies and no grants for anon/authenticated,
-- so only the server's service-role key can read or write it. Students and the public API
-- cannot see it. Deleting a student deletes the row.
begin;

create table if not exists student_password_vault (
  student_id uuid primary key references students(id) on delete cascade,
  school_id  uuid not null,
  ciphertext text not null,
  updated_at timestamptz not null default now()
);

alter table student_password_vault enable row level security;
revoke all on student_password_vault from public, anon, authenticated;

commit;
