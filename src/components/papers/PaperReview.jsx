import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { mediumLabel } from '../../lib/neetI18n'
import {
  bySubject, fetchQuestionsByIds, findQuestionsForPaper, maxMarks, parseQids, recountSources,
} from '../../lib/onlinePapers'
import QuestionView from '../shared/QuestionView'

/**
 * Full-screen review of a "same questions" online paper: every question with
 * its answer marked, add questions by Q ID, delete questions from the paper.
 * Nothing is written until "Save changes". Deleting here only takes the
 * question out of this paper; the question bank is not touched.
 */
export default function PaperReview({ paper, onClose, onSaved }) {
  const [saved, setSaved] = useState(null)       // question ids as stored
  const [questions, setQuestions] = useState(null)
  const [minutes, setMinutes] = useState(paper.duration_min)
  const [qidText, setQidText] = useState('')
  const [problems, setProblems] = useState([])
  const [added, setAdded] = useState([])         // ids added in this session, tagged "New"
  const [busy, setBusy] = useState(false)
  const listRef = useRef(null)
  const scrollTo = useRef(null)

  useEffect(() => {
    let cancelled = false
    fetchQuestionsByIds(paper.question_ids || []).then(qs => {
      if (cancelled) return
      const ordered = bySubject(qs, paper.sources)
      setSaved(ordered.map(q => q.id))
      setQuestions(ordered)
    }).catch(err => { toast.error(err.message); onClose() })
    return () => { cancelled = true }
  }, [paper.id])

  // The page behind must not scroll while this covers it.
  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])

  useEffect(() => {
    if (!scrollTo.current) return
    goTo(scrollTo.current)
    scrollTo.current = null
  }, [questions])

  const dirty = useMemo(() => !!questions && (
    Number(minutes) !== paper.duration_min || questions.map(q => q.id).join() !== saved.join()
  ), [questions, saved, minutes, paper.duration_min])

  function goTo(id) {
    listRef.current?.querySelector(`[data-qrow="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  async function add(e) {
    e.preventDefault()
    const qids = parseQids(qidText)
    if (!qids.length) { toast.error('Type a Q ID, e.g. NCU14025'); return }
    setBusy(true)
    try {
      const { found, problems: bad } = await findQuestionsForPaper(qids, { medium: paper.medium, inPaper: questions })
      if (found.length) {
        scrollTo.current = found[0].id
        setQuestions(list => bySubject([...list, ...found], paper.sources))
        setAdded(list => [...list, ...found.map(q => q.id)])
        toast.success(`${found.length} question${found.length === 1 ? '' : 's'} added. Click "Save changes" to keep.`, { position: 'bottom-center' })
      }
      setProblems(bad)
      setQidText(bad.map(b => b.qid).join(', '))
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  async function save() {
    const mins = Number(minutes)
    if (!questions.length) { toast.error('A paper needs at least one question'); return }
    if (!Number.isInteger(mins) || mins < 1) { toast.error('Enter the time in whole minutes'); return }
    setBusy(true)
    const { error } = await supabase.from('online_papers').update({
      question_ids: questions.map(q => q.id), sources: recountSources(paper.sources, questions), duration_min: mins,
    }).eq('id', paper.id)
    setBusy(false)
    if (error) { toast.error(error.message); return }
    toast.success('Paper updated')
    onSaved()
  }

  function close() {
    if (dirty && !window.confirm('Close without saving your changes?')) return
    onClose()
  }

  const n = questions?.length || 0
  return createPortal(
    <div className="attempt-reviewer" role="dialog" aria-modal="true" aria-label={`Review ${paper.title}`}>
      <div className="ar-header opr-header">
        <div className="ar-title"><span>{paper.title}</span></div>
        <span className="opr-count">{n} Qs · {maxMarks(n)} marks</span>
        <button className="btn btn-sm opr-save" disabled={!dirty || busy} onClick={save}>{busy ? 'Working…' : 'Save changes'}</button>
        <button className="btn btn-sm opr-close" onClick={close} aria-label="Close review"><X size={18} /></button>
      </div>

      <div className="opr-tools">
        <form className="opr-add" onSubmit={add}>
          <label htmlFor="opr-qid">Add by Q ID</label>
          <input id="opr-qid" className="form-control" placeholder="NCU14025, NCU14031" value={qidText} autoComplete="off"
            onChange={e => { setQidText(e.target.value); setProblems([]) }} />
          <button className="btn btn-primary btn-sm" disabled={busy || !questions}><Plus size={14} /> Add</button>
        </form>
        <label className="opr-time">Time (minutes)
          <input className="form-control" type="number" min="1" value={minutes} onChange={e => setMinutes(e.target.value)} />
        </label>
        {problems.length > 0 && (
          <ul className="opr-problems" role="alert">{problems.map(p => <li key={p.qid}><strong>{p.qid}</strong>: {p.reason}</li>)}</ul>
        )}
        {n > 0 && (
          <div className="opr-jump" aria-label="Jump to question">
            {questions.map((q, i) => <button key={q.id} type="button" className="ar-chip" onClick={() => goTo(q.id)}>{i + 1}</button>)}
          </div>
        )}
      </div>

      <div className="ar-content" ref={listRef}>
        <div className="opr-list">
          {!questions ? <div className="op-muted">Loading questions…</div> : !n ? (
            <div className="empty-state">No questions in this paper. Add some by Q ID above.</div>
          ) : questions.map((q, i) => (
            <article key={q.id} data-qrow={q.id} className="ar-card opr-card" lang={paper.medium}>
              <header>
                <strong>Q.{i + 1}</strong>
                <code>{q.qid}</code>
                <span className="op-muted">{q.subject} · {q.unit}</span>
                {added.includes(q.id) && <span className="badge badge-easy">New</span>}
                <button type="button" className="btn btn-ghost btn-sm opr-del" disabled={busy} title="Takes the question out of this paper. It stays in the question bank."
                  onClick={() => setQuestions(list => list.filter(x => x.id !== q.id))}><Trash2 size={14} /> Delete</button>
              </header>
              <QuestionView q={q} mode="admin" size="compact" />
            </article>
          ))}
          {n > 0 && <p className="op-muted opr-note">Deleting a question removes it from this paper only; it stays in the question bank. Students who have already started this {mediumLabel(paper.medium)} paper keep the questions they were given.</p>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
