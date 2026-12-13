-- ============================================================
-- Run this ONCE in the Supabase SQL Editor, BEFORE the "Board Papers" update
-- goes live. Lets the board-paper tables hold CBSE papers next to GSEB ones.
--   * gseb_papers.board: 'gseb' (every existing paper) or 'cbse'.
--   * CBSE exam values for session: 'term1' / 'term2' (the 2022 split exam);
--     a normal CBSE board exam uses 'march', like the GSEB main paper.
--   * One paper per board + subject + year + exam + medium + set.
-- The tables keep their gseb_ names so nothing else has to move.
-- ============================================================

alter table gseb_papers add column if not exists board text not null default 'gseb';

alter table gseb_papers drop constraint if exists gseb_papers_board_check;
alter table gseb_papers add constraint gseb_papers_board_check check (board in ('gseb', 'cbse'));

alter table gseb_papers drop constraint if exists gseb_papers_session_check;
alter table gseb_papers add constraint gseb_papers_session_check check (session in ('march', 'july', 'term1', 'term2'));

alter table gseb_papers drop constraint if exists gseb_papers_subject_year_session_medium_set_no_key;
alter table gseb_papers drop constraint if exists gseb_papers_board_subject_year_session_medium_set_no_key;
alter table gseb_papers add constraint gseb_papers_board_subject_year_session_medium_set_no_key
  unique (board, subject, year, session, medium, set_no);

create index if not exists idx_gseb_papers_board on gseb_papers(board, subject);
