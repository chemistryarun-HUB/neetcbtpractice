-- ============================================================
-- Student batches. Run this whole file ONCE in the Supabase SQL Editor,
-- BEFORE deploying the app version that ships with it.
-- It adds one empty column; no student's data changes.
-- ============================================================
alter table students add column if not exists batch text;

-- The faculty's student list (migration_student_login.sql), now with the batch.
create or replace function public.faculty_students(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform faculty_from_token(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'roll_number', roll_number, 'class', class, 'exam', exam,
      'neet_year', neet_year, 'medium', medium, 'batch', batch, 'is_active', is_active, 'created_at', created_at)
      order by name, id) from students), '[]'::jsonb);
end $$;

notify pgrst, 'reload schema';

-- Check: must show one row, "batch".
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'students' and column_name = 'batch';
