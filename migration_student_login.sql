-- ============================================================
-- Student login on the server, step 1 of 2.
-- Run this whole file ONCE in the Supabase SQL Editor, BEFORE deploying the
-- app version that ships with it. It only adds functions: the app that is
-- live now keeps working exactly as before, and no student's password changes.
--
-- Step 2 is migration_student_lock.sql. Run that only after the new app is
-- live and a few students have signed in with it.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- One row per signed-in device (also in migration_doubt_desk.sql).
create table if not exists student_sessions (
  token uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
alter table student_sessions enable row level security;   -- no policies: functions only

create or replace function public.is_bcrypt(p text)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select coalesce(p ~ '^\$2[abxy]\$[0-9]{2}\$.{53}$', false)
$$;

-- Passwords are plain text until step 2 and hashed after it; both must log in.
create or replace function public.student_password_ok(p_stored text, p_given text)
returns boolean language sql stable set search_path = public, extensions as $$
  select coalesce(case when is_bcrypt(p_stored) then p_stored = crypt(p_given, p_stored)
                       else p_stored = p_given end, false)
$$;
revoke execute on function public.student_password_ok(text, text) from public, anon, authenticated;

-- A student's own row as the browser may keep it: no password, no phones.
create or replace function public.student_public(s students)
returns jsonb language sql stable set search_path = public as $$
  select to_jsonb(s) - 'password_hash' - 'phone_student' - 'phone_mother' - 'phone_father'
$$;

create or replace function public.student_login(p_roll text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s students; t uuid;
begin
  select * into s from students where roll_number = trim(p_roll);
  if s.id is null or not student_password_ok(s.password_hash, p_password) then
    raise exception 'Incorrect roll number or password. If you forgot your password, ask your teacher for a new one.';
  end if;
  delete from student_sessions where expires_at < now();
  insert into student_sessions (student_id) values (s.id) returning token into t;
  return jsonb_build_object('token', t, 'student', student_public(s));
end $$;

-- The older Doubt Desk token call, still used by tabs opened before the update.
create or replace function public.student_session_start(p_roll text, p_password text)
returns uuid language sql security definer set search_path = public as $$
  select (student_login(p_roll, p_password)->>'token')::uuid
$$;

create or replace function public.student_from_token(p_token uuid)
returns students language plpgsql security definer set search_path = public as $$
declare s students;
begin
  select st.* into s from student_sessions x join students st on st.id = x.student_id
   where x.token = p_token and x.expires_at > now();
  if s.id is null then raise exception 'Session expired. Please log in again.'; end if;
  return s;
end $$;
revoke execute on function public.student_from_token(uuid) from public, anon, authenticated;

create or replace function public.student_me(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin return student_public(student_from_token(p_token)); end $$;

create or replace function public.student_logout(p_token uuid)
returns void language sql security definer set search_path = public as $$
  delete from student_sessions where token = p_token;
$$;

create or replace function public.student_change_password(p_token uuid, p_new text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s students;
begin
  s := student_from_token(p_token);
  if length(coalesce(p_new, '')) < 6 then raise exception 'Password must be at least 6 characters'; end if;
  -- Stored as typed until step 2, whose trigger hashes every write.
  update students set password_hash = p_new, is_first_login = false where id = s.id returning * into s;
  delete from student_sessions where student_id = s.id and token <> p_token;
  return student_public(s);
end $$;

-- A new password from the admin works straight away and signs the student out
-- of every device.
create or replace function public.admin_set_student_password(p_student_id uuid, p_password text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if length(coalesce(p_password, '')) < 4 then raise exception 'Password must be at least 4 characters'; end if;
  update students set password_hash = p_password where id = p_student_id;
  if not found then raise exception 'Student not found'; end if;
  delete from student_sessions where student_id = p_student_id;
end $$;

-- The student list for a signed-in faculty member: never a phone or password.
create or replace function public.faculty_students(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform faculty_from_token(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'roll_number', roll_number, 'class', class, 'exam', exam,
      'neet_year', neet_year, 'medium', medium, 'is_active', is_active, 'created_at', created_at)
      order by name, id) from students), '[]'::jsonb);
end $$;

grant execute on function public.student_login(text, text) to anon, authenticated;
grant execute on function public.student_session_start(text, text) to anon, authenticated;
grant execute on function public.student_me(uuid) to anon, authenticated;
grant execute on function public.student_logout(uuid) to anon, authenticated;
grant execute on function public.student_change_password(uuid, text) to anon, authenticated;
grant execute on function public.faculty_students(uuid) to anon, authenticated;
revoke execute on function public.admin_set_student_password(uuid, text) from public, anon;
grant execute on function public.admin_set_student_password(uuid, text) to authenticated;
