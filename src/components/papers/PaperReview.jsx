import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  bySubject, fetchQuestionsByIds, findQuestionsForPaper, maxMarks, parseQids, recountSources,
} from '../../lib/onlinePapers'
import QuestionReviewer from '../shared/QuestionReviewer'

/**
 * Review of a "same questions" online paper, on the question bank's own
 * full-screen reviewer (one question at a time, Admin / Student view, Edit)
 * with a bar to add questions by Q ID and a Delete button for each question.
 *
 * Which questions are in the paper, and its time, are written on "Save
 * paper". Delete only takes a question out of this paper. Edit is the
 * question bank's edit form, so it saves to the question itself straight away.
 */
export default function PaperReview({ paper, onClose, onSaved }) {
  const [saved, setSaved] = useState([])         // question ids as stored
  const [questions, setQuestions] = useState(null)
  const [index, setIndex] = useState(0)
  const [minutes, setMinutes] = useState(paper.duration_min)
  const [qidText, setQidText] = useState('')
  const [problems, setProblems] = useState([])
  const [busy, setBusy] = useState(false)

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

  const dirty = useMemo(() => !!questions && (
    Number(minutes) !== paper.duration_min || questions.map(q => q.id).join() !== saved.join()
  ), [questions, saved, minutes, paper.duration_min])

  async function add(e) {
    e.preventDefault()
    const qids = parseQids(qidText)
    if (!qids.length) { toast.error('Type a Q ID, e.g. NCU14025'); return }
    setBusy(true)
    try {
      const { found, problems: bad } = await findQuestionsForPaper(qids, { medium: paper.medium, inPaper: questions })
      if (found.length) {
        const next = bySubject([...questions, ...found], paper.sources)
        setQuestions(next)
        setIndex(next.findIndex(q => q.id === found[0].id))
        toast.success(`${found.length} question${found.length === 1 ? '' : 's'} added. Click "Save paper" to keep.`, { position: 'bottom-center' })
      }
      setProblems(bad)
      setQidText(bad.map(b => b.qid).join(', '))
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  function remove(q) {
    const next = questions.filter(x => x.id !== q.id)
    setQuestions(next)
    setIndex(i => Math.max(0, Math.min(i, next.length - 1)))
    toast(`${q.qid} deleted from this paper. Click "Save paper" to keep.`, { position: 'bottom-center' })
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
    if (dirty && !window.confirm('Close without saving your changes to this paper?')) return
    onClose()
  }

  const n = questions?.length || 0
  const toolbar = (
    <div className="opr-tools">
      <div className="opr-title"><strong title={paper.title}>{paper.title}</strong><span>{n} Qs · {maxMarks(n)} marks</span></div>
      <form className="opr-add" onSubmit={add}>
        <input className="form-control" placeholder="Add by Q ID, e.g. NCU14025, NCU14031" aria-label="Add by Q ID" value={qidText} autoComplete="off"
          onChange={e => { setQidText(e.target.value); setProblems([]) }} />
        <button className="btn btn-outline btn-sm" disabled={busy || !questions}><Plus size={14} /> Add</button>
      </form>
      <label className="opr-time">Time (min)
        <input className="form-control" type="number" min="1" value={minutes} onChange={e => setMinutes(e.target.value)} />
      </label>
      <button className="btn btn-primary btn-sm" disabled={!dirty || busy} onClick={save}>{busy ? 'Working…' : 'Save paper'}</button>
      {problems.length > 0 && (
        <ul className="opr-problems" role="alert">{problems.map(p => <li key={p.qid}><strong>{p.qid}</strong>: {p.reason}</li>)}</ul>
      )}
    </div>
  )

  return createPortal(n ? (
    <QuestionReviewer
      questions={questions} index={index} onIndexChange={setIndex} onClose={close}
      onSaved={row => setQuestions(list => list.map(x => (x.id === row.id ? { ...x, ...row } : x)))}
      toolbar={toolbar}
      renderActions={q => (
        <button className="opr-del" disabled={busy} onClick={() => remove(q)}
          title="Takes this question out of the paper. It stays in the question bank."><Trash2 size={13} /> Delete</button>
      )} />
  ) : (
    <div className="attempt-reviewer">
      <div className="ar-header"><button className="ar-close" onClick={close} aria-label="Close review"><X size={18} /></button></div>
      {toolbar}
      <div className="ar-content"><div className="empty-state">{questions ? 'No questions in this paper. Add some by Q ID above.' : 'Loading questions…'}</div></div>
    </div>
  ), document.body)
}
