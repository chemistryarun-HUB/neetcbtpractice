import { useState, useEffect, useRef } from 'react'
import * as XLSX from 'xlsx'
import { supabase } from '../../lib/supabase'
import { fetchStudents } from '../../lib/students'
import toast from 'react-hot-toast'
import { Plus, ChevronDown, ChevronUp, Pencil, Upload, RefreshCw } from 'lucide-react'
import Topbar from '../../components/shared/Topbar'
import AnswerGrid from '../../components/shared/AnswerGrid'
import OnlinePapersAdmin from '../../components/papers/OnlinePapersAdmin'
import PublishPaper from '../../components/papers/PublishPaper'
import { audienceText } from '../../lib/audience'
import { SUBJECTS, SUBJECT_LABELS, subjectRanges, totalQuestions, scorePaper } from '../../lib/practicePapers'

const Q_HEADER_KEYS = ['q no', 'q.no', 'qno', 'question no', 'question number', 'q']
const A_HEADER_KEYS = ['answer', 'ans', 'correct answer', 'key', 'correct option']

// Reads an uploaded workbook. Tolerant of header-name variations ("Q No" /
// "Q.No" / "Question No" / "Q", "Answer" / "Ans" / "Correct Answer" / "Key")
// and of answers written as "1", "(1)", "Option 1", etc — extracts the first
// digit 1-4 out of whatever's in the cell. A blank Answer cell just means
// that question hasn't been keyed yet, not an error — only a genuinely
// unparseable non-blank value or an out-of-range Q No gets flagged.
function parseKeyFile(arrayBuffer, totalQ) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' })

  // Prefer the first sheet, but fall back to any other sheet that actually
  // has recognizable "Q No"/"Answer" headers with data — handles workbooks
  // with a leading instructions/title sheet (like our own sample template).
  let rows = []
  for (const name of wb.SheetNames) {
    const candidateRows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: '' })
    const hasHeaders = candidateRows.some(r => {
      const keys = Object.keys(r).map(k => k.trim().toLowerCase())
      return Q_HEADER_KEYS.some(qk => keys.includes(qk)) && A_HEADER_KEYS.some(ak => keys.includes(ak))
    })
    if (hasHeaders) { rows = candidateRows; break }
    if (rows.length === 0) rows = candidateRows // keep first sheet as fallback for error reporting
  }

  const key = {}
  const skipped = []
  for (const row of rows) {
    const norm = {}
    for (const [k, v] of Object.entries(row)) norm[k.trim().toLowerCase()] = v
    const qRaw = Q_HEADER_KEYS.map(k => norm[k]).find(v => v !== undefined && v !== '')
    const aRaw = A_HEADER_KEYS.map(k => norm[k]).find(v => v !== undefined && v !== '')
    if (qRaw === undefined) continue // blank/header-only row
    const qNum = parseInt(String(qRaw).trim(), 10)
    if (!qNum || qNum < 1 || qNum > totalQ) { skipped.push(`Q${qRaw} (out of range 1-${totalQ})`); continue }
    if (aRaw === undefined) continue // no answer keyed for this question yet — not an error
    const digitMatch = String(aRaw).match(/[1-4]/)
    if (!digitMatch) { skipped.push(`Q${qNum} (no valid 1-4 answer found in "${aRaw}")`); continue }
    key[qNum] = digitMatch[0]
  }
  return { key, skipped, rowCount: rows.length }
}

// Per-subject question count + syllabus, with an include/exclude toggle so
// a Physics+Chemistry-only paper (or a Biology-only one) doesn't need the
// admin to know that typing "0" into a count field is how you'd do that —
// unchecking a subject visibly greys it out and zeroes its count, and
// re-checking restores a sensible default. Shared between the Add and Edit
// forms, which are otherwise identical, so the two can't drift apart.
function SubjectCountFields({ form, setForm }) {
  const [quickFill, setQuickFill] = useState('')

  function toggleSubject(s, include) {
    setForm(f => ({ ...f, [`${s}_count`]: include ? 45 : 0 }))
  }

  function applyQuickFill() {
    const n = Number(quickFill)
    if (!n || n < 1) { toast.error('Enter a valid question count first'); return }
    setForm(f => {
      const next = { ...f }
      for (const s of SUBJECTS) if (Number(f[`${s}_count`]) > 0) next[`${s}_count`] = n
      return next
    })
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label style={{ fontWeight: 600, fontSize: '0.8125rem' }}>Quick fill</label>
          <input type="number" min={1} className="form-control" style={{ width: '110px' }} placeholder="e.g. 40"
            value={quickFill} onChange={e => setQuickFill(e.target.value)} />
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={applyQuickFill}>Apply to all included sections</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
        {SUBJECTS.map(s => {
          const included = Number(form[`${s}_count`]) > 0
          return (
            <div key={s} className="form-group" style={{ margin: 0, opacity: included ? 1 : 0.55, transition: 'opacity 0.15s' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input type="checkbox" checked={included} onChange={e => toggleSubject(s, e.target.checked)} />
                  {SUBJECT_LABELS[s]}
                </label>
                {included && form[`syllabus_${s}`] && (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }}
                    onClick={() => setForm(f => ({ ...f, [`syllabus_${s}`]: '' }))}>
                    Clear
                  </button>
                )}
              </div>
              <input type="number" min={1} className="form-control" style={{ marginBottom: '0.5rem', marginTop: '0.4rem' }}
                value={form[`${s}_count`]} disabled={!included}
                onChange={e => setForm(f => ({ ...f, [`${s}_count`]: e.target.value }))} placeholder="Question count" />
              <textarea className="form-control" rows={3} placeholder={`${SUBJECT_LABELS[s]} syllabus`}
                value={form[`syllabus_${s}`]} disabled={!included}
                onChange={e => setForm(f => ({ ...f, [`syllabus_${s}`]: e.target.value }))} />
            </div>
          )
        })}
      </div>
    </>
  )
}

const NAV = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/students', label: 'Students' },
  { to: '/admin/faculty', label: 'Faculty' },
  { to: '/admin/questions', label: 'Questions' },
  { to: '/admin/key-changes', label: 'Answer Keys' },
  { to: '/admin/videos', label: 'Lectures' },
  { to: '/admin/doubts', label: 'Doubts' },
  { to: '/admin/performance', label: 'Performance' },
  { to: '/admin/practice-papers', label: 'Practice Papers' },
  { to: '/admin/gseb', label: 'Board Papers' },
]

const BLANK_FORM = {
  name: '',
  physics_count: 45, chemistry_count: 45, botany_count: 45, zoology_count: 45,
  syllabus_physics: '', syllabus_chemistry: '', syllabus_botany: '', syllabus_zoology: '',
}

// Also the faculty Practice Papers page: with `facultyId` it lists and
// creates only that faculty member's own papers.
export default function AdminPracticePapers({ nav = NAV, facultyId = null }) {
  const [papers, setPapers] = useState([])
  const [kind, setKind] = useState('online')
  const [loading, setLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [form, setForm] = useState(BLANK_FORM)
  const [saving, setSaving] = useState(false)
  const [expandedId, setExpandedId] = useState(null)
  const [keyOpenId, setKeyOpenId] = useState(null) // which paper's Answer Key grid is expanded (collapsed by default — admin opens a paper mainly to see submissions)
  const [submissions, setSubmissions] = useState({}) // paperId -> rows
  const [savingKey, setSavingKey] = useState(false)
  const [regradingId, setRegradingId] = useState(null) // paperId currently being re-graded
  const [publishing, setPublishing] = useState(null) // paper whose "who should see it" window is open
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState(BLANK_FORM)
  const [editSaving, setEditSaving] = useState(false)
  const saveTimers = useRef({})  // paperId -> setTimeout handle, for debounced key autosave
  const pendingKeys = useRef({}) // paperId -> latest answer_key not yet confirmed saved

  useEffect(() => { loadPapers() }, [])
  // Flush anything still pending if the admin navigates away entirely — the
  // debounce timer alone can't survive a full page unload.
  useEffect(() => () => { for (const paperId of Object.keys(pendingKeys.current)) flushSave(paperId) }, [])

  async function flushSave(paperId) {
    clearTimeout(saveTimers.current[paperId])
    const newKey = pendingKeys.current[paperId]
    if (newKey === undefined) return
    delete pendingKeys.current[paperId]
    setSavingKey(true)
    const { error } = await supabase.from('practice_papers').update({ answer_key: newKey }).eq('id', paperId)
    setSavingKey(false)
    if (error) toast.error(error.message)
  }

  // Debounced per-paper autosave for answer-key taps. Reading/writing the key
  // only inside setPapers' updater (never off a closure-captured `paper` prop)
  // means rapid taps always compose onto the truly latest key instead of a
  // stale snapshot racing another tap's in-flight Supabase write. The debounce
  // alone would still lose the very last tap if the admin collapses the panel
  // or navigates away within the debounce window, so callers also flush
  // explicitly on those transitions (see openPaper below).
  function tapKey(paperId, q, letter) {
    setPapers(prev => prev.map(p => {
      if (p.id !== paperId) return p
      const newKey = { ...(p.answer_key || {}) }
      if (letter) newKey[q] = letter; else delete newKey[q]
      pendingKeys.current[paperId] = newKey
      clearTimeout(saveTimers.current[paperId])
      saveTimers.current[paperId] = setTimeout(() => flushSave(paperId), 400)
      return { ...p, answer_key: newKey }
    }))
  }

  async function handleKeyFileUpload(paper, e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const buf = await file.arrayBuffer()
    let parsed
    try {
      parsed = parseKeyFile(buf, totalQuestions(paper))
    } catch (err) {
      toast.error('Could not read that file: ' + err.message)
      return
    }
    if (Object.keys(parsed.key).length === 0) {
      toast.error(`No valid answers found. Expected columns "Q No" and "Answer" — found: ${parsed.rowCount ? 'unrecognized headers' : 'empty sheet'}`, { duration: 8000 })
      return
    }
    clearTimeout(saveTimers.current[paper.id]) // an upload supersedes any pending tap-entry save
    const mergedKey = { ...(paper.answer_key || {}), ...parsed.key }
    setPapers(prev => prev.map(p => p.id === paper.id ? { ...p, answer_key: mergedKey } : p))
    setSavingKey(true)
    const { error } = await supabase.from('practice_papers').update({ answer_key: mergedKey }).eq('id', paper.id)
    setSavingKey(false)
    if (error) { toast.error(error.message); return }
    const parts = [`Uploaded ${Object.keys(parsed.key).length} answers.`]
    if (parsed.skipped.length) parts.push(`Skipped ${parsed.skipped.length} invalid row(s): ${parsed.skipped.slice(0, 5).join(', ')}${parsed.skipped.length > 5 ? '…' : ''}`)
    toast.success(parts.join(' '), { duration: 8000 })
  }

  async function loadPapers() {
    setLoading(true)
    let q = facultyId
      ? supabase.from('practice_papers').select('*').eq('created_by', facultyId)
      : supabase.from('practice_papers').select('*, author:created_by(name, faculty_code)')
    let { data, error } = await q.order('created_at', { ascending: false })
    // Before migration_faculty_portal.sql there is no created_by to join on.
    if (error && !facultyId) ({ data, error } = await supabase.from('practice_papers').select('*').order('created_at', { ascending: false }))
    if (error) toast.error(error.message)
    setPapers(data || [])
    setLoading(false)
  }

  async function loadSubmissions(paperId) {
    const { data, error } = await supabase
      .from('practice_paper_attempts')
      .select('id, student_id, score, correct_count, wrong_count, skipped_count, submitted_at')
      .eq('paper_id', paperId)
      .order('score', { ascending: false })
    if (error) { toast.error(error.message); return }
    const names = await fetchStudents().catch(err => { toast.error(err.message); return [] })
    const byId = Object.fromEntries(names.map(s => [s.id, s]))
    setSubmissions(prev => ({ ...prev, [paperId]: (data || []).map(r => ({ ...r, students: byId[r.student_id] })) }))
  }

  // Student scores are computed once at submission time and stored statically
  // (see scorePaper in lib/practicePapers.js) — there's no live join against
  // the key, so a key correction after students have already submitted does
  // nothing to their stored marks on its own. This re-runs scorePaper for
  // every existing submission against whatever the key currently says and
  // overwrites the stored score fields, using each attempt's saved raw
  // `responses` (nothing needs to be re-collected from students).
  async function regradeAttempts(paper) {
    await flushSave(paper.id) // make sure any in-flight key edit is saved first, or we'd regrade against a stale key
    setRegradingId(paper.id)
    try {
      const { data: attempts, error } = await supabase
        .from('practice_paper_attempts')
        .select('id, responses, score, correct_count, wrong_count, skipped_count')
        .eq('paper_id', paper.id)
      if (error) throw error
      if (!attempts.length) { toast('No submissions to re-grade yet.'); return }

      const currentPaper = papers.find(p => p.id === paper.id) || paper
      const changed = []
      for (const a of attempts) {
        const r = scorePaper(currentPaper, a.responses || {})
        if (r.score !== a.score || r.correct !== a.correct_count || r.wrong !== a.wrong_count || r.skipped !== a.skipped_count) {
          changed.push({ id: a.id, ...r })
        }
      }
      if (!changed.length) { toast.success(`All ${attempts.length} submission(s) already match the current key.`); return }

      for (const c of changed) {
        const { error: uerr } = await supabase.from('practice_paper_attempts').update({
          score: c.score, correct_count: c.correct, wrong_count: c.wrong, skipped_count: c.skipped,
          subject_breakdown: c.subject_breakdown,
        }).eq('id', c.id)
        if (uerr) throw uerr
      }
      toast.success(`Re-graded ${changed.length} of ${attempts.length} submission(s) against the current key.`, { duration: 6000 })
      loadSubmissions(paper.id)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setRegradingId(null)
    }
  }

  async function handleAddPaper(e) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Paper name is required'); return }
    setSaving(true)
    try {
      const record = {
        name: form.name.trim(),
        physics_count: Number(form.physics_count) || 0,
        chemistry_count: Number(form.chemistry_count) || 0,
        botany_count: Number(form.botany_count) || 0,
        zoology_count: Number(form.zoology_count) || 0,
        syllabus_physics: form.syllabus_physics,
        syllabus_chemistry: form.syllabus_chemistry,
        syllabus_botany: form.syllabus_botany,
        syllabus_zoology: form.syllabus_zoology,
        ...(facultyId ? { created_by: facultyId } : {}),
      }
      const { error } = await supabase.from('practice_papers').insert([record])
      if (error) throw error
      toast.success('Paper created!')
      setForm(BLANK_FORM)
      setShowAddForm(false)
      loadPapers()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Publishing asks who the paper is for first (PublishPaper).
  async function openPublish(paper) {
    await flushSave(paper.id) // don't let the reload afterwards clobber an unsaved key edit
    setPublishing(paper)
  }

  async function unpublish(paper) {
    await flushSave(paper.id)
    const { error } = await supabase.from('practice_papers').update({ is_active: false }).eq('id', paper.id)
    if (error) { toast.error(error.message); return }
    toast.success('Hidden from students')
    loadPapers()
  }

  async function openPaper(paper) {
    if (expandedId) await flushSave(expandedId) // leaving a paper's key-entry panel
    setKeyOpenId(null) // Answer Key grid always starts collapsed when a paper (re)opens
    if (expandedId === paper.id) { setExpandedId(null); return }
    setExpandedId(paper.id)
    if (!submissions[paper.id]) loadSubmissions(paper.id)
  }

  async function toggleKeySection(paperId) {
    if (keyOpenId === paperId) { await flushSave(paperId); setKeyOpenId(null); return }
    setKeyOpenId(paperId)
  }

  function openEdit(paper) {
    setEditForm({
      name: paper.name,
      physics_count: paper.physics_count, chemistry_count: paper.chemistry_count,
      botany_count: paper.botany_count, zoology_count: paper.zoology_count,
      syllabus_physics: paper.syllabus_physics || '', syllabus_chemistry: paper.syllabus_chemistry || '',
      syllabus_botany: paper.syllabus_botany || '', syllabus_zoology: paper.syllabus_zoology || '',
    })
    setEditingId(paper.id)
    if (expandedId !== paper.id) { setExpandedId(paper.id); if (!submissions[paper.id]) loadSubmissions(paper.id) }
  }

  async function handleEditSave(paper) {
    if (!editForm.name.trim()) { toast.error('Paper name is required'); return }
    const countChanged = SUBJECTS.some(s => Number(editForm[`${s}_count`]) !== paper[`${s}_count`])
    if (countChanged && Object.keys(paper.answer_key || {}).length > 0) {
      const ok = window.confirm('Changing question counts shifts question numbering for later subjects, which would misalign the existing answer key. The answer key will be cleared — you\'ll need to re-enter it. Continue?')
      if (!ok) return
    }
    setEditSaving(true)
    try {
      const record = {
        name: editForm.name.trim(),
        physics_count: Number(editForm.physics_count) || 0,
        chemistry_count: Number(editForm.chemistry_count) || 0,
        botany_count: Number(editForm.botany_count) || 0,
        zoology_count: Number(editForm.zoology_count) || 0,
        syllabus_physics: editForm.syllabus_physics,
        syllabus_chemistry: editForm.syllabus_chemistry,
        syllabus_botany: editForm.syllabus_botany,
        syllabus_zoology: editForm.syllabus_zoology,
        ...(countChanged ? { answer_key: {} } : {}),
      }
      const { error } = await supabase.from('practice_papers').update(record).eq('id', paper.id)
      if (error) throw error
      toast.success('Paper updated!')
      setEditingId(null)
      loadPapers()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setEditSaving(false)
    }
  }

  return (
    <div className="dashboard">
      <Topbar links={nav} />
      <div className="page-content">
        {!facultyId && (
          <>
            <div className="page-header"><h2>Practice Papers</h2></div>
            <div className="tabs">
              <button className={`tab-btn ${kind === 'online' ? 'active' : ''}`} onClick={() => setKind('online')}>Online papers</button>
              <button className={`tab-btn ${kind === 'omr' ? 'active' : ''}`} onClick={() => setKind('omr')}>OMR papers (answer key)</button>
            </div>
          </>
        )}
        {kind === 'online' && !facultyId ? <OnlinePapersAdmin /> : (<>
        <div className="page-header">
          {facultyId ? <h2>Practice Papers</h2> : <span />}
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddForm(s => !s)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Plus size={15} /> Add Paper
          </button>
        </div>

        {showAddForm && (
          <div className="card card-body" style={{ marginBottom: '1.5rem' }}>
            <form onSubmit={handleAddPaper}>
              <div className="form-group">
                <label style={{ fontWeight: 600 }}>Paper Name *</label>
                <input className="form-control" placeholder="e.g. PPP-1201_A" value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div style={{ marginTop: '1rem' }}>
                <SubjectCountFields form={form} setForm={setForm} />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                <button className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : 'Create Paper'}</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setShowAddForm(false); setForm(BLANK_FORM) }}>Cancel</button>
              </div>
            </form>
          </div>
        )}

        {publishing && <PublishPaper paper={publishing} table="practice_papers" onClose={() => setPublishing(null)} onDone={() => { setPublishing(null); loadPapers() }} />}

        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center' }}>Loading…</div>
        ) : papers.length === 0 ? (
          <div className="empty-state">No practice papers yet — click "Add Paper" to create one.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {papers.map(paper => {
              const isOpen = expandedId === paper.id
              const keyFilled = Object.keys(paper.answer_key || {}).length
              const total = totalQuestions(paper)
              const rows = submissions[paper.id] || []
              return (
                <div key={paper.id} className="card">
                  <div style={{ padding: '0.875rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', cursor: 'pointer' }}
                    onClick={() => openPaper(paper)}>
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {paper.name}
                        {paper.author && <span className="badge" style={{ marginLeft: '0.5rem', background: '#eef2ff', color: '#4338ca', fontWeight: 600 }}>by {paper.author.name} · {paper.author.faculty_code}</span>}
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--gray-500)' }}>
                        {total} questions · key {keyFilled}/{total} filled · {rows.length || (submissions[paper.id] ? 0 : '—')} submissions
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }} onClick={e => e.stopPropagation()}>
                      <span className={`badge ${paper.is_active ? 'badge-easy' : 'badge-locked'}`}>{paper.is_active ? 'Published' : 'Draft'}</span>
                      {paper.is_active && <button className="badge badge-link" title="Change who can see it" onClick={() => openPublish(paper)}>{audienceText(paper)}</button>}
                      <button className={`btn btn-sm ${paper.is_active ? 'btn-outline' : 'btn-primary'}`} onClick={() => (paper.is_active ? unpublish(paper) : openPublish(paper))}>{paper.is_active ? 'Unpublish' : 'Publish'}</button>
                      <button className="btn btn-outline btn-sm" title="Edit paper" onClick={() => openEdit(paper)}>
                        <Pencil size={14} />
                      </button>
                      <button className="btn btn-outline btn-sm" onClick={() => openPaper(paper)}>
                        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    </div>
                  </div>

                  {isOpen && editingId === paper.id && (
                    <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid var(--gray-100)', background: '#fffbeb' }}>
                      <div className="form-group">
                        <label style={{ fontWeight: 600 }}>Paper Name *</label>
                        <input className="form-control" value={editForm.name}
                          onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
                      </div>
                      <div style={{ marginTop: '1rem' }}>
                        <SubjectCountFields form={editForm} setForm={setEditForm} />
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button className="btn btn-primary btn-sm" disabled={editSaving} onClick={() => handleEditSave(paper)}>{editSaving ? 'Saving…' : 'Save Changes'}</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                      </div>
                    </div>
                  )}

                  {isOpen && editingId !== paper.id && (
                    <div style={{ padding: '0 1.25rem 1.25rem', borderTop: '1px solid var(--gray-100)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', margin: '1rem 0 0.5rem' }}>
                        <h3 style={{ fontSize: '0.9rem', margin: 0 }}>Submissions</h3>
                        {rows.length > 0 && (
                          <button className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                            disabled={regradingId === paper.id}
                            title="Re-score every existing submission against the current answer key — use this after fixing a wrong key"
                            onClick={() => regradeAttempts(paper)}>
                            <RefreshCw size={14} />
                            {regradingId === paper.id ? 'Re-grading…' : 'Regrade Submissions'}
                          </button>
                        )}
                      </div>
                      {rows.length === 0 ? (
                        <div className="empty-state">No student submissions yet</div>
                      ) : (
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>Student</th>
                                <th>Roll No.</th>
                                <th style={{ textAlign: 'right' }}>Score</th>
                                <th style={{ textAlign: 'right' }}>Correct</th>
                                <th style={{ textAlign: 'right' }}>Wrong</th>
                                <th style={{ textAlign: 'right' }}>Skipped</th>
                                <th>Submitted</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map(row => (
                                <tr key={row.id}>
                                  <td>{row.students?.name}</td>
                                  <td><code>{row.students?.roll_number}</code></td>
                                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{row.score}</td>
                                  <td style={{ textAlign: 'right', color: 'var(--green)' }}>{row.correct_count}</td>
                                  <td style={{ textAlign: 'right', color: 'var(--red)' }}>{row.wrong_count}</td>
                                  <td style={{ textAlign: 'right', color: 'var(--gray-400)' }}>{row.skipped_count}</td>
                                  <td style={{ fontSize: '0.8125rem', color: 'var(--gray-500)' }}>{new Date(row.submitted_at).toLocaleString('en-IN')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', margin: '1.5rem 0 0.5rem' }}>
                        <button className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                          onClick={() => toggleKeySection(paper.id)}>
                          {keyOpenId === paper.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          Answer Key ({keyFilled}/{total} filled) {savingKey && keyOpenId === paper.id && <span style={{ fontWeight: 400, color: 'var(--gray-400)' }}>(saving…)</span>}
                        </button>
                        {keyOpenId === paper.id && (
                          <label className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', margin: 0 }}>
                            <Upload size={14} /> Upload Key (Excel)
                            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={e => handleKeyFileUpload(paper, e)} />
                          </label>
                        )}
                      </div>
                      {keyOpenId === paper.id && (
                        <AnswerGrid
                          subjects={subjectRanges(paper)}
                          values={paper.answer_key || {}}
                          onChange={(q, letter) => tapKey(paper.id, q, letter)}
                        />
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        </>)}
      </div>
    </div>
  )
}
