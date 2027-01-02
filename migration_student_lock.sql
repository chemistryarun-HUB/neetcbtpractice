-- ============================================================
-- Student login on the server, step 2 of 2: lock the students table.
-- Run this ONLY after migration_student_login.sql has been run, the new app
-- is live, and a few students have signed in with it.
--
-- After this:
--   * only the admin login can read or change the students table;
--   * every password is stored hashed. Students keep the password they have,
--     but nobody, the admin included, can read it any more. The hashing cannot
--     be undone; a forgotten password is replaced from Admin > Students.
--
-- If something goes wrong, migration_student_unlock.sql opens the table again.
-- Runs as one transaction: on any error nothing is changed.
-- ============================================================
begin;

do $$ begin
  if to_regprocedure('public.student_login(text,text)') is null then
    raise exception 'Run migration_student_login.sql first.';
  end if;
  if not exists (select 1 from admins) then
    raise exception 'No admin account found: locking now would shut everyone out.';
  end if;
end $$;

-- Hash whatever is written to password_hash, so new students added by the
-- admin and changed passwords are never stored as typed.
create or replace function public.students_hash_password()
returns trigger language plpgsql set search_path = public, extensions as $$
begin
  if not is_bcrypt(new.password_hash) then
    new.password_hash := crypt(new.password_hash, gen_salt('bf', 8));
  end if;
  return new;
end $$;
drop trigger if exists students_hash_password on students;
create trigger students_hash_password before insert or update of password_hash on students
  for each row execute function public.students_hash_password();

update students set password_hash = password_hash where not is_bcrypt(password_hash);

-- Drop every existing policy, whatever it is called on the live database.
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'students' loop
    execute format('drop policy %I on public.students', p.policyname);
  end loop;
end $$;
alter table students enable row level security;
create policy "Admin manages students" on students
  for all using (public.is_admin()) with check (public.is_admin());

commit;

-- Check: must show one policy, and 0 passwords left as plain text.
select (select string_agg(policyname, ', ') from pg_policies where schemaname = 'public' and tablename = 'students') as policies,
       (select count(*) from students where not is_bcrypt(password_hash)) as plain_passwords;
