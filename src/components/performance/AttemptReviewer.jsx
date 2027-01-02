import { useEffect, useMemo, useRef, useState } from 'react'
import { X, ChevronLeft, ChevronRight, Bookmark } from 'lucide-react'
import BilingualQuestion from '../shared/BilingualQuestion'
import MathText from '../shared/MathText'
import InfoTooltip from '../shared/InfoTooltip'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { attemptGrading } from '../../lib/attemptGrading'
import { accuracyOf, totalQuestions, fmtDuration, unitName, unitNumberLabel, levelDef } from '../../lib/performanceMetrics'
import { fromCourseUnitId, levelBadge, MARKS_CORRECT } from '../../lib/constants'
import { supabase } from '../../lib/supabase'
import { saveMistakeEntry, typeKeysFor } from '../../lib/mistakeCopy'
import { neetT } from '../../lib/neetI18n'
import { useAuth } from '../../hooks/useAuth'
import toast from 'react-hot-toast'
import DoubtPanel, { DoubtButton } from '../doubts/DoubtPanel'

// Same three colours as the Correct/Wrong/Skipped result tiles, so the palette
// at the bottom reads as those tiles broken out question by question.
const STATUS = {
  correct: { label: 'Correct', fg: '#15803d', bg: '#dcfce7', border: '#86efac', solid: '#16a34a' },
  wrong:   { label: 'Wrong',   fg: '#b91c1c', bg: '#fee2e2', border: '#fca5a5', solid: '#dc2626' },
  skipped: { label: 'Skipped', fg: '#b45309', bg: '#fffbeb', border: '#fcd34d', solid: '#d97706' },
}
const FILTERS = [
  [null, 'All'],
  ['correct', 'Correct'],
  ['wrong', 'Wrong'],
  ['skipped', 'Skipped'],
  ['bookmarked', 'Bookmarked'],
]

/**
 * Full-screen, one-question-at-a-time replay of a submitted attempt.
 *
 * Modelled on the admin's QuestionReviewer (and rendering options through the
 * same QuestionView), which is far easier to actually study from than the
 * long scrolling list this replaced: the question gets the whole screen at
 * the size it was sat at, and the numbered palette underneath doubles as a
 * map of the whole test — green/red/amber at a glance, one tap to any of them.
 *
 * Numbers are the order the student saw the questions in, and stay put when
 * filtering, so "Q7" in the Wrong view is the same Q7 as in All.
 *
 * `questions === null` means still loading.
 */
export default function AttemptReviewer({ attempt, questions, studentName, attemptNo, initialFilter = null, onClose }) {
  useBodyScrollLock()
  const grading = useMemo(() => attemptGrading(attempt), [attempt])
  const [filter, setFilter] = useState(initialFilter)
  const [pos, setPos] = useState(0)
  const paletteRef = useRef(null)
  const contentRef = useRef(null)
  const { role, user } = useAuth()
  // Only the student whose attempt this is marks it; admin and faculty just read.
  const ownAttempt = role === 'student' && user?.id === attempt.student_id
  const t = neetT(ownAttempt ? user.medium : 'en')
  const [errorTypes, setErrorTypes] = useState({})
  const [bookmarks, setBookmarks] = useState({})
  // Doubt Desk: test accounts only (students.doubt_desk), own NEET attempts only.
  const [doubtOpen, setDoubtOpen] = useState(false)
  const doubtDeskOn = ownAttempt && !!user?.doubt_desk && attempt.kind !== 'gseb'

  // Same entry the Mistake Copy reads, so marking it in either place shows in both.
  useEffect(() => {
    let cancelled = false
    const ids = attempt.question_ids || []
    if (ids.length === 0) return undefined
    supabase.from('mistake_entries').select('question_id, error_type, bookmarked')
      .eq('student_id', attempt.student_id).in('question_id', ids)
      .then(({ data }) => {
        if (cancelled) return
        setErrorTypes(Object.fromEntries((data || []).map(e => [e.question_id, e.error_type])))
        setBookmarks(Object.fromEntries((data || []).filter(e => e.bookmarked).map(e => [e.question_id, true])))
      })
    return () => { cancelled = true }
  }, [attempt.id])

  async function toggleBookmark(questionId) {
    const next = !bookmarks[questionId]
    setBookmarks(prev => ({ ...prev, [questionId]: next }))
    try {
      await saveMistakeEntry(attempt.student_id, questionId, { bookmarked: next })
    } catch {
      setBookmarks(prev => ({ ...prev, [questionId]: !next }))
      toast.error(t.mcSaveFailed)
    }
  }

  async function chooseErrorType(questionId, type) {
    setErrorTypes(prev => ({ ...prev, [questionId]: type }))
    try {
      await saveMistakeEntry(attempt.student_id, questionId, { error_type: type })
    } catch {
      toast.error(t.mcSaveFailed)
    }
  }

  const items = useMemo(() => (questions || []).map((q, i) => ({
    q, num: i + 1, status: grading.statusOf(q), keyChanged: grading.keyChangedOf(q),
  })), [questions, grading])

  const counts = useMemo(() => {
    const c = { all: items.length, correct: 0, wrong: 0, skipped: 0, bookmarked: 0 }
    for (const it of items) { c[it.status]++; if (bookmarks[it.q.id]) c.bookmarked++ }
    return c
  }, [items, bookmarks])

  // Bookmarked is not a result like the other three: it cuts across them.
  const matches = it => (filter === 'bookmarked' ? !!bookmarks[it.q.id] : it.status === filter)
  const visible = filter ? items.filter(matches) : items
  const index = Math.min(pos, Math.max(visible.length - 1, 0))
  const cur = visible[index]
  const atFirst = index <= 0
  const atLast = index >= visible.length - 1

  function pickFilter(f) {
    setFilter(f)
    setPos(0)
  }
  function go(delta) {
    const next = index + delta
    if (next >= 0 && next < visible.length) setPos(next)
  }

  // Fresh question, fresh scroll; and keep the current chip in view in the
  // palette strip as ← / → walk past the edge of it.
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0
    paletteRef.current?.querySelector('[data-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [cur?.q.id])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); if (doubtOpen) setDoubtOpen(false); else onClose(); return }
      // Arrows and letters belong to the Error Type dropdown (and the Doubt Desk box) while it has focus.
      if (['SELECT', 'INPUT', 'TEXTAREA'].includes(e.target?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return
      switch (e.key) {
        case 'ArrowRight': e.preventDefault(); go(1); break
        case 'ArrowLeft':  e.preventDefault(); go(-1); break
        case 'Home':       e.preventDefault(); setPos(0); break
        case 'End':        e.preventDefault(); setPos(visible.length - 1); break
        case 'a': case 'A': pickFilter(null); break
        case 'c': case 'C': pickFilter('correct'); break
        case 'w': case 'W': pickFilter('wrong'); break
        case 's': case 'S': pickFilter('skipped'); break
        case 'b': case 'B': if (ownAttempt && cur) toggleBookmark(cur.q.id); break
        default: break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })   // no dep array: the handler closes over index/visible, which change every render

  // A GSEB attempt has no unit or level, and is 1 mark a question.
  const gseb = attempt.kind === 'gseb'
  const total = totalQuestions(attempt)
  const maxScore = gseb ? total : total * MARKS_CORRECT
  const lDef = gseb ? null : levelDef(attempt.unit_id, attempt.level)
  const syllabus = gseb ? '' : [unitName(attempt.unit_id), lDef && `${lDef.name}${lDef.topic && lDef.topic !== lDef.name ? ` — ${lDef.topic}` : ''}`]
    .filter(Boolean).join(' · ')

  return (
    <div className={`attempt-reviewer${doubtDeskOn && doubtOpen ? ' doubt-open' : ''}`} role="dialog" aria-label="Attempt review">
      {/* ── Header: ONE slim row — which attempt · filter · how it went. It
             used to be a two-line header plus a separate filter bar, ~160px of
             chrome before the question even started. ── */}
      <div className="ar-header">
        <button onClick={onClose} title="Close (Esc)" className="ar-close" aria-label="Close review">
          <X size={18} />
        </button>

        {/* "·" between every pair: "Unit 01 Level 03" butts two numbers
            together — the "Level 3 2 times" misread this app has hit before. */}
        <div className="ar-title">
          {gseb ? (
            <span className="ar-gseb-title" title={attempt.review_title}>{attempt.review_title}</span>
          ) : (
            <>
              <span>{fromCourseUnitId(attempt.unit_id).subject !== 'Chemistry' && `${fromCourseUnitId(attempt.unit_id).subject} · `}{unitNumberLabel(attempt.unit_id, { pad: true })}</span>
              <span className="ar-sep">·</span>
              <span>{levelBadge(attempt.unit_id, attempt.level, { pad: true })}</span>
              <InfoTooltip text={syllabus} align="left" />
            </>
          )}
          {attemptNo != null && (
            <span className="ar-attempt"><span className="ar-sep">·</span><span className="ar-wide-only">Attempt </span>#{attemptNo}</span>
          )}
          {studentName && <span className="ar-student" title={studentName}><span className="ar-sep">·</span>{studentName}</span>}
        </div>

        {/* Correct/Wrong/Skipped — the old result tiles, as a switch in the
            bar. Narrow screens get the same choice as a dropdown. */}
        <div className="ar-seg" role="tablist" aria-label="Filter questions">
          {FILTERS.map(([key, label]) => {
            const active = filter === key
            const tone = key ? STATUS[key] : null
            return (
              <button key={label} role="tab" aria-selected={active} onClick={() => pickFilter(key)}
                className={`ar-seg-btn${active ? ' active' : ''}`}
                title={`Show ${key ? label.toLowerCase() : 'all'} questions (${label[0]})`}
                style={active && tone ? { color: tone.fg } : undefined}>
                {tone && <span className="ar-dot" style={{ background: tone.solid }} />}
                {/* Status words drop to just the coloured dot when space runs short. */}
                <span className={tone ? 'ar-seg-label' : undefined}>{label}</span>
                <strong>{key ? counts[key] : counts.all}</strong>
              </button>
            )
          })}
        </div>
        <select className="ar-seg-select" aria-label="Filter questions"
          value={filter ?? 'all'} onChange={e => pickFilter(e.target.value === 'all' ? null : e.target.value)}>
          {FILTERS.map(([key, label]) => (
            <option key={label} value={key ?? 'all'}>{label} · {key ? counts[key] : counts.all}</option>
          ))}
        </select>

        <div className="ar-stats" title={`Score ${attempt.score ?? 0}/${maxScore} · Accuracy ${accuracyOf(attempt).toFixed(0)}% · Time ${fmtDuration(attempt.time_taken)}`}>
          <span><small className="ar-wide-only">Score</small> {attempt.score ?? 0}<em>/{maxScore}</em></span>
          <span className="ar-stat-extra"><small>Accuracy</small> {accuracyOf(attempt).toFixed(0)}%</span>
          <span className="ar-stat-extra"><small>Time</small> {fmtDuration(attempt.time_taken)}</span>
        </div>
      </div>

      {/* ── The question itself ── */}
      <div ref={contentRef} className="ar-content">
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          {questions === null ? (
            <div className="empty-state">Loading questions…</div>
          ) : !cur ? (
            <div className="ar-card" style={{ textAlign: 'center', color: 'var(--gray-500)', padding: '3rem 1.5rem' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>{filter === 'wrong' ? '🎉' : filter === 'correct' ? '📘' : '✨'}</div>
              <div style={{ fontWeight: 700, color: 'var(--gray-700)' }}>
                {filter === 'wrong' ? 'No wrong answers in this attempt!'
                  : filter === 'bookmarked' ? t.mcNoBookmarks
                  : filter === 'skipped' ? 'Nothing skipped — every question was answered.'
                  : filter === 'correct' ? 'No correct answers in this attempt yet.'
                  : 'No questions found for this attempt.'}
              </div>
              {filter && (
                <button className="btn btn-ghost btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => pickFilter(null)}>
                  Show all questions
                </button>
              )}
            </div>
          ) : (
            <div className="ar-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 800, color: 'var(--gray-500)' }}>Q{cur.num}.</span>
                <code style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)' }}>{cur.q.qid}</code>
                {cur.q.difficulty_level && (
                  <span className={`badge badge-${cur.q.difficulty_level.toLowerCase()}`}>{cur.q.difficulty_level}</span>
                )}
                {cur.q.question_tag && (
                  <span className="badge" style={{ background: '#f0fdf4', color: '#15803d' }}>{cur.q.question_tag}</span>
                )}
                {/* Wrong or skipped under the current key, the same two the Mistake Copy
                    collects: a skipped question has a reason too (time, guess, ...). */}
                {(cur.keyChanged?.now ?? cur.status) !== 'correct' && (ownAttempt ? (
                  <select className={`ar-error-select et-select et-${errorTypes[cur.q.id] || 'none'}`} aria-label={t.mcErrorType} value={errorTypes[cur.q.id] || ''}
                    onChange={e => { chooseErrorType(cur.q.id, e.target.value); e.target.blur() }}>
                    <option value="" disabled>{cur.status === 'skipped' ? t.mcSelectSkipReason : t.mcSelectType}</option>
                    {typeKeysFor(cur.status === 'skipped', errorTypes[cur.q.id]).map(type => <option key={type} value={type}>{t.mcErrorTypes[type]}</option>)}
                  </select>
                ) : errorTypes[cur.q.id] && (
                  <span className="badge" style={{ background: 'var(--gray-100)', color: 'var(--gray-700)' }}>{t.mcErrorTypes[errorTypes[cur.q.id]]}</span>
                ))}
                <span className="ar-card-right">
                  {/* Any question can be starred, right, wrong or skipped. Others see
                      the star but can't change it. */}
                  {(ownAttempt || bookmarks[cur.q.id]) && (
                    <button type="button" className={`ar-bookmark${bookmarks[cur.q.id] ? ' on' : ''}${ownAttempt ? '' : ' readonly'}`}
                      aria-label={t.mcBookmark} aria-pressed={!!bookmarks[cur.q.id]} title={`${t.mcBookmark} (B)`}
                      onClick={() => ownAttempt && toggleBookmark(cur.q.id)}>
                      <Bookmark size={17} fill={bookmarks[cur.q.id] ? 'currentColor' : 'none'} />
                    </button>
                  )}
                  <span className="badge" style={{
                    background: STATUS[cur.status].bg, color: STATUS[cur.status].fg,
                    border: `1px solid ${STATUS[cur.status].border}`, fontSize: '0.8rem', padding: '0.25rem 0.75rem',
                  }}>
                    {cur.status === 'correct' ? '✓ ' : cur.status === 'wrong' ? '✗ ' : '– '}{STATUS[cur.status].label}
                  </span>
                </span>
              </div>

              {cur.keyChanged && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '0.6rem 0.8rem', fontSize: '0.8125rem', color: '#92400e', marginBottom: '1rem', lineHeight: 1.5 }}>
                  <strong>Answer key updated.</strong> This question’s key was corrected after the attempt — it was graded <strong>{cur.keyChanged.graded}</strong> at the time, and the right answer is now shown below. The score above is unchanged.
                </div>
              )}

              <BilingualQuestion
                q={cur.q}
                mode="review"
                size="full"
                options={grading.optionsFor(cur.q)}
                isChosen={opt => grading.isChosen(cur.q, opt)}
              />

              {doubtDeskOn && <DoubtButton onClick={() => setDoubtOpen(true)} />}

              {cur.status === 'skipped' && (
                <div style={{ marginTop: '1rem', fontSize: '0.8125rem', color: '#b45309', background: '#fffbeb', border: '1px dashed #fcd34d', borderRadius: 8, padding: '0.5rem 0.75rem' }}>
                  Not answered — the correct answer is highlighted in green.
                </div>
              )}

              {(cur.q.explanation || cur.q.explanation_image) && (
                <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'var(--gray-50)', borderRadius: 8, fontSize: '0.9375rem', whiteSpace: 'pre-wrap' }}>
                  <strong>Explanation:</strong> <MathText text={cur.q.explanation} />
                  {cur.q.explanation_image && <img src={cur.q.explanation_image} alt="Explanation" style={{ display: 'block', maxWidth: '100%', marginTop: '0.5rem' }} />}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Footer: prev / question palette / next ── */}
      <div className="ar-footer">
        <button className="btn btn-ghost btn-sm" onClick={() => go(-1)} disabled={atFirst || !cur}
          style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }} aria-label="Previous question">
          <ChevronLeft size={16} /> <span className="ar-nav-label">Previous</span>
        </button>

        <div ref={paletteRef} className="ar-palette">
          {visible.map((it, i) => {
            const current = i === index
            const tone = STATUS[it.status]
            return (
              <button key={it.q.id} data-current={current} onClick={() => setPos(i)}
                title={`Q${it.num} · ${it.q.qid} · ${tone.label}${it.keyChanged ? ' · answer key updated' : ''}`}
                className="ar-chip"
                style={{
                  background: current ? tone.solid : tone.bg,
                  color: current ? '#fff' : tone.fg,
                  borderColor: current ? tone.solid : tone.border,
                  boxShadow: current ? `0 0 0 2px #fff, 0 0 0 4px ${tone.solid}` : 'none',
                }}>
                {it.num}
                {bookmarks[it.q.id] && <span className="ar-chip-star">★</span>}
                {it.keyChanged && <span className="ar-chip-flag" />}
              </button>
            )
          })}
        </div>

        <div className="ar-count">{cur ? `${index + 1} of ${visible.length}` : '0 of 0'}</div>

        {atLast && cur ? (
          <button className="btn btn-primary btn-sm" onClick={onClose} style={{ flexShrink: 0 }}>
            Done
          </button>
        ) : (
          <button className="btn btn-primary btn-sm" onClick={() => go(1)} disabled={!cur}
            style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }} aria-label="Next question">
            <span className="ar-nav-label">Next</span> <ChevronRight size={16} />
          </button>
        )}
      </div>

      <div className="ar-hints">
        <span><kbd>←</kbd> <kbd>→</kbd> prev / next</span>
        <span><kbd>A</kbd> all</span>
        <span><kbd>C</kbd> correct</span>
        <span><kbd>W</kbd> wrong</span>
        <span><kbd>S</kbd> skipped</span>
        {ownAttempt && <span><kbd>B</kbd> bookmark</span>}
        <span><kbd>Home</kbd> <kbd>End</kbd> first / last</span>
        <span><kbd>Esc</kbd> close</span>
      </div>

      {doubtDeskOn && doubtOpen && cur && (() => {
        const opts = grading.optionsFor(cur.q)
        return (
          <DoubtPanel key={cur.q.id} attempt={attempt} q={cur.q} num={cur.num} chapter={syllabus}
            shownOrder={opts.map(o => o.key)} chosenKey={opts.find(o => grading.isChosen(cur.q, o))?.key || null}
            onClose={() => setDoubtOpen(false)} />
        )
      })()}
    </div>
  )
}
