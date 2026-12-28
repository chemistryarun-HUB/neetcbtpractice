-- ============================================================
-- WHO A PRACTICE PAPER IS FOR
--
-- Asked each time a practice paper (online or OMR) is published:
--   everyone         all three columns empty
--   a class          class_filter and/or target_year
--   chosen students  student_ids
--
-- Papers already published stay visible to the same students as before.
--
-- Run this ONCE in the Supabase SQL Editor. Safe to run again.
-- ============================================================

alter table online_papers
  add column if not exists student_ids uuid[];

alter table practice_papers
  add column if not exists class_filter text,
  add column if not exists target_year text,
  add column if not exists student_ids uuid[];

-- Lets the app see the new columns straight away.
notify pgrst, 'reload schema';
