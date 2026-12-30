-- Emergency undo for migration_student_lock.sql: opens the students table to
-- the app key again. Passwords stay hashed and logins keep working. Run it
-- only if the lock causes a problem, and lock again once that is fixed.
drop policy if exists "Students accessible by faculty and admin" on students;
create policy "Students accessible by faculty and admin" on students for all using (true);
