// Online practice papers: built by the admin from the question bank, taken by
// students on their dashboard (migration_online_papers.sql).
//
//   mode 'same'   — one fixed list of questions (paper.question_ids); each
//                   student sees it in their own question and option order
//   mode 'random' — each student draws their own questions from the paper's
//                   sources when they start it
//
// A source is { subject, unit_id, level, count }: unit_id is the practice unit
// id (Physics +100, Biology +200), level null means the whole unit (CCT).
// It may also narrow the questions:
//   sources  source groups to take from (lib/sources.js); left out = all
//   mix      how many of each difficulty, { Easy: 5, Medium: 10, Hard: 5 };
//            left out = any. count is then the sum.
import { supabase } from './supabase'
import { fromCourseUnitId, levelBadge, MARKS_CORRECT, MARKS_WRONG } from './constants'
import { practiceUnitName, courseUnitId } from './subjects'
import { correctOptionKey } from './questionOptions'
import { DIFFICULTIES, sourceGroup } from './sources'

export const PAPER_MODES = {
  same: 'Same questions for all (shuffled per student)',
  random: 'Different questions for each student',
}

export function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// "Chemistry · Unit 6 Equilibrium · Level 3" / "... · CCT (whole unit)"
export function sourceLabel(src) {
  const { subject, unit } = fromCourseUnitId(src.unit_id)
  const where = src.level == null ? 'CCT (whole unit)' : levelBadge(src.unit_id, src.level, { subject })
  const mix = src.mix && DIFFICULTIES.filter(d => src.mix[d]).map(d => `${src.mix[d]} ${d}`).join(', ')
  return [subject, `Unit ${unit} ${practiceUnitName(src.unit_id)}`, where, src.sources?.length && src.sources.join(', '), mix].filter(Boolean).join(' · ')
}

/** Does a question come from one of the source groups this source allows? */
const inSources = (src, q) => !src.sources?.length || src.sources.includes(sourceGroup(q))

/** Could this source have supplied this question? */
export function sourceFits(src, q) {
  const { subject, unit } = fromCourseUnitId(src.unit_id)
  return subject === q.subject && Number(/^Unit (\d+)/.exec(q.unit || '')?.[1]) === unit
    && (src.level == null || Number(src.level) === Number(q.level)) && inSources(src, q) && (!src.mix || !!src.mix[q.difficulty_level])
}

export const paperQuestionCount = paper => paper.mode === 'same'
  ? (paper.question_ids || []).length
  : (paper.sources || []).reduce((t, s) => t + (Number(s.count) || 0), 0)

/** Every live question a source can draw from (published, active, right medium). */
export async function fetchSourcePool(src, medium) {
  const { subject, unit } = fromCourseUnitId(src.unit_id)
  const out = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from('questions').select('*')
      .eq('subject', subject).ilike('unit', `Unit ${unit} -%`)
      .eq('medium', medium || 'en').eq('is_active', true).eq('is_published', true)
    if (src.level != null) q = q.eq('level', Number(src.level))
    const { data, error } = await q.range(from, from + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out.filter(q => inSources(src, q))
}

/**
 * What a unit has to offer the paper form: one light row per live question,
 * { level, group, difficulty }.
 */
export async function fetchUnitStock(subject, unit, medium) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('questions').select('id, level, source, question_tag, difficulty_level')
      .eq('subject', subject).ilike('unit', `Unit ${unit} -%`)
      .eq('medium', medium || 'en').eq('is_active', true).eq('is_published', true)
      .order('id').range(from, from + 999)
    if (error) throw error
    out.push(...(data || []).map(q => ({ level: q.level, group: sourceGroup(q), difficulty: q.difficulty_level })))
    if (!data || data.length < 1000) break
  }
  return out
}

/**
 * Draws each source's count at random (or its count of each difficulty), never
 * the same question twice across sources.
 * Returns { questions, short: [{ src, difficulty, wanted, got }] }.
 */
export async function drawQuestions(sources, medium) {
  const taken = new Set()
  const questions = [], short = []
  for (const src of sources) {
    const pool = shuffle((await fetchSourcePool(src, medium)).filter(q => !taken.has(q.id)))
    const parts = src.mix ? DIFFICULTIES.map(d => [d, Number(src.mix[d]) || 0]) : [[null, Number(src.count) || 0]]
    for (const [difficulty, wanted] of parts) {
      const pick = pool.filter(q => !difficulty || q.difficulty_level === difficulty).slice(0, wanted)
      pick.forEach(q => taken.add(q.id))
      questions.push(...pick)
      if (pick.length < wanted) short.push({ src, difficulty, wanted, got: pick.length })
    }
  }
  return { questions, short }
}

export async function fetchQuestionsByIds(ids) {
  const out = []
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('questions').select('*').in('id', ids.slice(i, i + 200))
    if (error) throw error
    out.push(...(data || []))
  }
  const byId = new Map(out.map(q => [q.id, q]))
  return ids.map(id => byId.get(id)).filter(Boolean)
}

/** Q IDs typed by the admin, split on commas, spaces or new lines, without repeats. */
export const parseQids = text => [...new Set(String(text || '').toUpperCase().split(/[\s,;]+/).filter(Boolean))]

/**
 * Looks up typed Q IDs for a paper. Only questions a student could be given are
 * accepted: live, in the paper's medium and not already in it.
 * Returns { found: [question], problems: [{ qid, reason }] }, both in typed order.
 */
export async function findQuestionsForPaper(qids, { medium, inPaper }) {
  const rows = []
  for (let i = 0; i < qids.length; i += 200) {
    const { data, error } = await supabase.from('questions').select('*').in('qid', qids.slice(i, i + 200))
    if (error) throw error
    rows.push(...(data || []))
  }
  const byQid = new Map(rows.map(q => [q.qid, q]))
  const have = new Set(inPaper.map(q => q.id))
  const found = [], problems = []
  for (const qid of qids) {
    const q = byQid.get(qid)
    const reason = !q ? 'not found in the question bank'
      : have.has(q.id) ? 'already in this paper'
      : (q.medium || 'en') !== (medium || 'en') ? 'is in the other medium'
      : !q.is_active ? 'is inactive in the question bank'
      : !q.is_published ? 'is a draft. Publish it in the question bank first'
      : null
    if (reason) problems.push({ qid, reason })
    else found.push(q)
  }
  return { found, problems }
}

/**
 * After a fixed paper is edited by hand: the same sources with their counts
 * matching the questions now in it. Questions from elsewhere add a whole-unit
 * source; a source with nothing left is dropped. A difficulty mix becomes the
 * mix the paper now has.
 */
export function recountSources(sources, questions) {
  const out = (sources || []).map(s => ({ ...s, count: 0, ...(s.mix && { mix: {} }) }))
  for (const q of questions) {
    const unit = Number(/^Unit (\d+)/.exec(q.unit || '')?.[1])
    const unit_id = courseUnitId(q.subject, unit)
    // The narrowest source that fits: a level before the whole unit, chosen
    // source groups before all of them.
    let src = out.filter(s => sourceFits({ ...s, mix: null }, q))
      .sort((a, b) => (a.level == null) - (b.level == null) || !a.sources?.length - !b.sources?.length)[0]
    if (!src) { src = { subject: q.subject, unit_id, level: null, count: 0 }; out.push(src) }
    src.count++
    if (src.mix) src.mix[q.difficulty_level] = (src.mix[q.difficulty_level] || 0) + 1
  }
  return out.filter(s => s.count > 0)
}

// Subjects appear in the order the admin added them to the paper's sources
// (e.g. Chemistry, Physics, Biology). Subjects not in the sources go last.
export function subjectOrder(sources) {
  const out = []
  for (const s of sources || []) {
    const subject = s.subject || fromCourseUnitId(s.unit_id).subject
    if (subject && !out.includes(subject)) out.push(subject)
  }
  return out
}

/** Sorts questions into subject blocks; within a subject they keep their order. */
export function bySubject(questions, sources) {
  const order = subjectOrder(sources)
  const rank = subj => { const i = order.indexOf(subj); return i < 0 ? order.length : i }
  return [...questions].sort((a, b) => rank(a.subject) - rank(b.subject))
}

/** A student's order: subject blocks in the paper's order, questions shuffled inside each block. */
export function shuffleWithinSubjects(questions, sources) {
  const blocks = new Map()
  for (const q of bySubject(questions, sources)) {
    if (!blocks.has(q.subject)) blocks.set(q.subject, [])
    blocks.get(q.subject).push(q)
  }
  return [...blocks.values()].flatMap(shuffle)
}

/** [{ subject, start, end }] index ranges of each subject block in an ordered list. */
export function subjectSections(questions) {
  const out = []
  questions.forEach((q, i) => {
    const last = out[out.length - 1]
    if (last && last.subject === q.subject) last.end = i
    else out.push({ subject: q.subject, start: i, end: i })
  })
  return out
}

// class_filter value of a paper that is on nobody's dashboard: students reach it
// only through the link the admin sends them.
export const LINK_ONLY = 'Link only'

/** The address that takes a student straight to a paper. */
export const paperLink = id => `${window.location.origin}${import.meta.env.BASE_URL}student/paper/${id}`

/** May this student take the paper, when they open its link? */
export const canOpenPaper = (paper, student) => paper.class_filter === LINK_ONLY || paperIsFor(paper, student)

/** Is this paper shown on this student's dashboard? */
export function paperIsFor(paper, student) {
  if ((paper.medium || 'en') !== (student.medium || 'en')) return false
  if (paper.class_filter && paper.class_filter !== student.class) return false
  if (paper.target_year && String(paper.target_year) !== String(student.neet_year || '')) return false
  return true
}

/** Grades responses ({ questionId: 'option2' }) the same way a level test does. */
export function gradePaper(questions, responses) {
  const correct_ids = [], wrong_ids = [], skipped_ids = []
  for (const q of questions) {
    const sel = responses[q.id]
    if (!sel) skipped_ids.push(q.id)
    else if (sel === correctOptionKey(q)) correct_ids.push(q.id)
    else wrong_ids.push(q.id)
  }
  return {
    correct_ids, wrong_ids, skipped_ids,
    correct_count: correct_ids.length, wrong_count: wrong_ids.length, skipped_count: skipped_ids.length,
    score: correct_ids.length * MARKS_CORRECT + wrong_ids.length * MARKS_WRONG,
  }
}

export const maxMarks = n => n * MARKS_CORRECT

export const isSetupMissing = err => /online_paper|relation .* does not exist|schema cache/i.test(err?.message || '')
