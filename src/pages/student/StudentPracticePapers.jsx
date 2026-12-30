import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { LogOut, ArrowLeft, CheckCircle2, PlayCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import AnswerGrid from '../../components/shared/AnswerGrid'
import InfoTooltip from '../../components/shared/InfoTooltip'
import { SUBJECTS, SUBJECT_LABELS, SUBJECT_COLORS, subjectRanges, totalQuestions, scorePaper } from '../../lib/practicePapers'
import { paperQuestionCount, maxMarks } from '../../lib/onlinePapers'
import { paperIsFor } from '../../lib/audience'

// The syllabus preview shown inside the "i" popover on a paper's card — all
// four subjects at a glance, so a student can judge whether a paper is worth
// attempting before committing to it.
function SyllabusPreview({ paper }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {SUBJECTS.map(s => (paper[`${s}_count`] > 0 && paper[`syllabus_${s}`]) ? (
        <div key={s}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: SUBJECT_COLORS[s].color, opacity: 0.9 }}>{SUBJECT_LABELS[s]}</div>
          <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>{paper[`syllabus_${s}`]}</div>
        </div>
      ) : null)}
    </div>
  )
}

export default function StudentPracticePapers() {
  const { user, logout } = useAuth()
  const [papers, setPapers] = useState([])
  const [attempts, setAttempts] = useState({}) // paperId -> attempt row
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null) // paper object
  const [mode, setMode] = useState('answering') // 'answering' | 'result'
  const [responses, setResponses] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [resultFilter, setResultFilter] = useState(null) // null | 'correct' | 'wrong' | 'skipped'

  const navigate = useNavigate()
  const [me, setMe] = useState({})                // this student's class, year and medium as saved now
  const [online, setOnline] = useState([])        // online papers meant for this student
  const [onlineAttempts, setOnlineAttempts] = useState({})

  useEffect(() => { load(); loadOnline() }, [])

  // Online papers: published, matching this student's medium / class / year.
  // Before the setup SQL has run the tables don't exist; the page then just
  // shows the OMR papers as before.
  async function loadOnline() {
    const [{ data: me }, { data: list }, { data: atts }] = await Promise.all([
      supabase.from('students').select('medium, class, neet_year').eq('id', user.id).maybeSingle(),
      supabase.from('online_papers').select('*').eq('is_published', true).order('created_at', { ascending: false }),
      supabase.from('online_paper_attempts').select('paper_id, submitted, score, question_ids').eq('student_id', user.id),
    ])
    const student = { ...user, ...(me || {}) }
    const byPaper = Object.fromEntries((atts || []).map(a => [a.paper_id, a]))
    setOnline((list || []).filter(p => paperIsFor(p, student) || byPaper[p.id]))
    setOnlineAttempts(byPaper)
  }

  async function load() {
    setLoading(true)
    // The two queries are independent — run them together instead of one
    // after the other, since each round-trip costs ~250-350ms on its own.
    // The list view also never needs answer_key (only the opened paper
    // does, fetched fresh in openPaper below), so it's left out here —
    // it's the single largest field on a full paper (up to ~2KB for a
    // 180-question key) and pointless to pull for every card up front.
    const columns = 'id, name, physics_count, chemistry_count, botany_count, zoology_count, syllabus_physics, syllabus_chemistry, syllabus_botany, syllabus_zoology, is_active, created_at'
    const list = cols => supabase.from('practice_papers').select(cols).eq('is_active', true).order('created_at', { ascending: false })
    let [papersRes, attemptsRes, { data: current }] = await Promise.all([
      list(`${columns}, class_filter, target_year, student_ids`),
      supabase.from('practice_paper_attempts').select('*').eq('student_id', user.id),
      supabase.from('students').select('medium, class, neet_year').eq('id', user.id).maybeSingle(),
    ])
    // Before migration_paper_audience.sql every paper is for everyone.
    if (papersRes.error) papersRes = await list(columns)
    setMe(current || {})
    if (papersRes.error) { toast.error(papersRes.error.message); setLoading(false); return }
    const byPaper = Object.fromEntries((attemptsRes.data || []).map(a => [a.paper_id, a]))
    setPapers((papersRes.data || []).filter(p => paperIsFor(p, { ...user, ...current }) || byPaper[p.id]))
    setAttempts(byPaper)
    setLoading(false)
  }

  async function openPaper(paper) {
    setSelected(paper) // show syllabus/title immediately — everything but the key is already in hand
    setResultFilter(null)
    const existing = attempts[paper.id]
    if (existing) {
      setResponses(existing.responses || {})
      setMode('result')
    } else {
      setResponses({})
      setMode('answering')
    }
    // answer_key was intentionally left out of the list query — fetch this
    // one paper's full row now that the student has actually opened it.
    const { data } = await supabase.from('practice_papers').select('*').eq('id', paper.id).single()
    // The list may be old: the paper can have been hidden, or given to another class, since.
    if (data && !existing && !(data.is_active && paperIsFor(data, { ...user, ...me }))) {
      toast.error('This paper is not for you. Please ask your teacher.')
      setSelected(null)
      load()
      return
    }
    if (data) setSelected(data)
  }

  async function handleSubmit() {
    setSubmitting(true)
    try {
      const result = scorePaper(selected, responses)
      const record = {
        paper_id: selected.id,
        student_id: user.id,
        responses,
        correct_count: result.correct,
        wrong_count: result.wrong,
        skipped_count: result.skipped,
        score: result.score,
        subject_breakdown: result.subject_breakdown,
      }
      const { error } = await supabase.from('practice_paper_attempts').upsert([record], { onConflict: 'paper_id,student_id' })
      if (error) throw error
      setAttempts(prev => ({ ...prev, [selected.id]: record }))
      setMode('result')
      setResultFilter(null)
      toast.success('Scored!')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLogout() {
    await logout()
  }

  if (selected) {
    const attempt = attempts[selected.id]
    const total = totalQuestions(selected)
    return (
      <div className="dashboard">
        <header className="topbar">
          <Link to="/student/dashboard" className="topbar-brand" style={{ color: '#fff', textDecoration: 'none' }}>NEETCBT</Link>
          <div className="topbar-nav" style={{ alignItems: 'center', gap: '1rem' }}>
            <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.875rem' }}>{user.name} ({user.roll_number})</span>
            <button onClick={handleLogout} title="Logout" style={{ color: 'rgba(255,255,255,0.85)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem' }}>
              <LogOut size={16} /> Logout
            </button>
          </div>
        </header>
        <div className="page-content">
          <button className="btn btn-ghost btn-sm" style={{ marginBottom: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }} onClick={() => setSelected(null)}>
            <ArrowLeft size={14} /> Back to Practice Papers
          </button>
          <div className="page-header">
            <h2>{selected.name}</h2>
          </div>

          {mode === 'result' && attempt ? (
            <>
              <div className="result-tiles">
                <div className={`result-tile correct ${resultFilter === 'correct' ? 'active' : ''}`} onClick={() => setResultFilter(f => f === 'correct' ? null : 'correct')}>
                  <div className="tile-num">{attempt.correct_count}</div><div className="tile-label">Correct</div>
                </div>
                <div className={`result-tile wrong ${resultFilter === 'wrong' ? 'active' : ''}`} onClick={() => setResultFilter(f => f === 'wrong' ? null : 'wrong')}>
                  <div className="tile-num">{attempt.wrong_count}</div><div className="tile-label">Wrong</div>
                </div>
                <div className={`result-tile skipped ${resultFilter === 'skipped' ? 'active' : ''}`} onClick={() => setResultFilter(f => f === 'skipped' ? null : 'skipped')}>
                  <div className="tile-num">{attempt.skipped_count}</div><div className="tile-label">Skipped</div>
                </div>
              </div>
              <div className="card card-body" style={{ marginBottom: '1.5rem', display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                <div><div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>Score</div><div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{attempt.score}</div></div>
                {SUBJECTS.map(s => {
                  const b = attempt.subject_breakdown?.[s]
                  if (!b) return null
                  return (
                    <div key={s}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>{SUBJECT_LABELS[s]}</div>
                      <div style={{ fontSize: '1.0625rem', fontWeight: 700 }}>{b.score} <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--gray-500)' }}>({b.correct}/{b.correct + b.wrong + b.skipped})</span></div>
                    </div>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <button className="btn btn-outline btn-sm" onClick={() => setMode('answering')}>Redo my answers</button>
                {resultFilter && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setResultFilter(null)}>
                    Showing {resultFilter} only — click to show all
                  </button>
                )}
              </div>
              <AnswerGrid subjects={subjectRanges(selected)} values={responses} correctKey={selected.answer_key || {}} filterStatus={resultFilter} />
            </>
          ) : (
            <>
              {SUBJECTS.some(s => selected[`${s}_count`] > 0 && selected[`syllabus_${s}`]) && (
                <div className="card card-body" style={{ marginBottom: '1.5rem' }}>
                  {SUBJECTS.map(s => (selected[`${s}_count`] > 0 && selected[`syllabus_${s}`]) ? (
                    <div key={s} style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: SUBJECT_COLORS[s].color }}>{SUBJECT_LABELS[s]}</div>
                      <div style={{ fontSize: '0.875rem', color: 'var(--gray-600)', whiteSpace: 'pre-wrap' }}>{selected[`syllabus_${s}`]}</div>
                    </div>
                  ) : null)}
                </div>
              )}
              <AnswerGrid subjects={subjectRanges(selected)} values={responses} onChange={(q, letter) => setResponses(prev => { const next = { ...prev }; if (letter) next[q] = letter; else delete next[q]; return next })} />
              <button className="btn btn-primary" style={{ marginTop: '1rem', width: '100%' }} disabled={submitting} onClick={handleSubmit}>
                {submitting ? 'Scoring…' : `Submit & Score (${Object.keys(responses).length}/${total} answered)`}
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="topbar-brand">NEETCBT</div>
        <div className="topbar-nav" style={{ alignItems: 'center', gap: '1rem' }}>
          <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.875rem' }}>{user.name} ({user.roll_number})</span>
          <button onClick={handleLogout} title="Logout" style={{ color: 'rgba(255,255,255,0.85)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem' }}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </header>
      <div className="page-content">
        <div className="page-header">
          <h2>Practice Papers</h2>
          <Link to="/student/dashboard" className="btn btn-ghost btn-sm">Back to Syllabus</Link>
        </div>

        {online.length > 0 && (
          <div className="op-student-list">
            {online.map(p => {
              const a = onlineAttempts[p.id]
              const n = a?.question_ids?.length || paperQuestionCount(p)
              return (
                <button key={p.id} className="card perf-clickable-card op-student-card" onClick={() => navigate(`/student/paper/${p.id}`)}>
                  <div className="op-student-top">
                    <strong>{p.title}</strong>
                    <span className="op-student-meta">{n} Qs · {maxMarks(n)} marks</span>
                  </div>
                  {a?.submitted ? (
                    <div className="op-status done"><CheckCircle2 size={16} /> Scored {a.score} / {maxMarks(n)}, tap to review answers</div>
                  ) : a ? (
                    <div className="op-status going"><PlayCircle size={16} /> Started, tap to continue</div>
                  ) : (
                    <div className="op-status new"><PlayCircle size={16} /> New paper, tap to start</div>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center' }}>Loading…</div>
        ) : papers.length === 0 ? (
          online.length ? null : <div className="empty-state">No practice papers available yet — check back soon.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {papers.map(paper => {
              const attempt = attempts[paper.id]
              const total = totalQuestions(paper)
              const hasSyllabus = SUBJECTS.some(s => paper[`${s}_count`] > 0 && paper[`syllabus_${s}`])
              return (
                <div key={paper.id} className="card perf-clickable-card" style={{ padding: '1rem 1.25rem', cursor: 'pointer' }}
                  onClick={() => openPaper(paper)}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {paper.name}
                      {hasSyllabus && (
                        <span onClick={e => e.stopPropagation()}>
                          <InfoTooltip content={<SyllabusPreview paper={paper} />} align="left" wide size="lg" />
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--gray-400)', whiteSpace: 'nowrap', flexShrink: 0 }}>{total} Qs · {total * 4} marks</div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', margin: '0.6rem 0' }}>
                    {subjectRanges(paper).filter(r => r.count > 0).map(r => (
                      <span key={r.subject} style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.15rem 0.55rem', borderRadius: '999px', background: SUBJECT_COLORS[r.subject].bg, color: SUBJECT_COLORS[r.subject].color }}>
                        {SUBJECT_LABELS[r.subject]} {r.count}
                      </span>
                    ))}
                  </div>

                  {attempt ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius)', background: '#f0fdf4', color: '#15803d', fontWeight: 600, fontSize: '0.875rem' }}>
                      <CheckCircle2 size={16} /> Scored {attempt.score} / {total * 4} — tap to review
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius)', background: 'var(--primary-light, #eff6ff)', color: 'var(--primary)', fontWeight: 600, fontSize: '0.875rem' }}>
                      <PlayCircle size={16} /> Not attempted — tap to start
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
