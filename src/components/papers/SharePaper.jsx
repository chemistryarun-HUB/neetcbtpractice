import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Copy, MessageCircle, Search, Users, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { CLASSES } from '../../lib/students'
import { waLink } from '../../lib/performanceMetrics'
import { LINK_ONLY, canOpenPaper, maxMarks, paperLink, paperQuestionCount } from '../../lib/onlinePapers'

const STATUSES = { new: 'Not started', going: 'In progress', done: 'Submitted' }

function messageFor(paper, student) {
  const n = paperQuestionCount(paper)
  return [
    student ? `Hello ${student.name},` : 'Hello students,',
    `Your test is ready: *${paper.title}*`,
    `${n} questions · ${maxMarks(n)} marks`,
    '',
    'Tap to open the test:',
    paperLink(paper.id),
    '',
    student ? `Sign in with your Roll No. ${student.roll_number} and password.` : 'Sign in with your roll number and password.',
  ].join('\n')
}

/** Sends one online paper's link to students: copy it, post it in a WhatsApp group, or message students one by one. */
export default function SharePaper({ paper, onClose, onChanged }) {
  const [p, setP] = useState(paper)
  const [students, setStudents] = useState(null)
  const [status, setStatus] = useState({})      // student id -> 'going' | 'done'
  const [opened, setOpened] = useState({})      // students whose chat was opened from this window
  const [search, setSearch] = useState('')
  const [cls, setCls] = useState('')
  const [show, setShow] = useState('')
  const [busy, setBusy] = useState(false)
  const link = paperLink(p.id)

  useEffect(() => {
    Promise.all([
      supabase.from('students').select('id, name, roll_number, class, medium, neet_year, is_active, phone_student, phone_mother, phone_father').order('name'),
      supabase.from('online_paper_attempts').select('student_id, submitted').eq('paper_id', paper.id),
    ]).then(([list, atts]) => {
      const err = list.error || atts.error
      if (err) toast.error(err.message)
      setStudents((list.data || []).filter(s => s.is_active !== false))
      setStatus(Object.fromEntries((atts.data || []).map(a => [a.student_id, a.submitted ? 'done' : 'going'])))
    })
  }, [paper.id])

  async function update(patch, message) {
    setBusy(true)
    const { error } = await supabase.from('online_papers').update(patch).eq('id', p.id)
    setBusy(false)
    if (error) { toast.error(error.message); return }
    setP(x => ({ ...x, ...patch }))
    toast.success(message)
    onChanged()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Link copied')
    } catch { toast.error('Could not copy. Select the link and copy it yourself.') }
  }

  const allowed = useMemo(() => (students || []).filter(s => canOpenPaper(p, s)), [students, p])
  const statusOf = s => status[s.id] || 'new'
  const rows = allowed.filter(s => {
    const q = search.trim().toLowerCase()
    return (!q || s.name.toLowerCase().includes(q) || String(s.roll_number).toLowerCase().includes(q))
      && (!cls || s.class === cls) && (!show || statusOf(s) === show)
  })

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Share test" onClick={onClose}>
      <div className="modal sp-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span>Share test: {p.title}</span>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body">
          {!p.is_published && (
            <div className="sp-draft">
              <span>This paper is a draft. The link will not open until you publish it.</span>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => update({ is_published: true }, 'Published')}>Publish now</button>
            </div>
          )}

          <label className="sp-who">
            <span>Who can take this test</span>
            <select className="form-control" disabled={busy} value={p.class_filter || ''} onChange={e => update({ class_filter: e.target.value || null }, 'Saved')}>
              <option value="">All classes</option>
              {CLASSES.map(c => <option key={c}>{c}</option>)}
              <option value={LINK_ONLY}>Only students with the link</option>
            </select>
            <small>{p.class_filter === LINK_ONLY
              ? 'The test does not appear on the dashboard. Any of your students who opens the link can take it.'
              : 'These students also see the test on their dashboard. The link takes them straight to it.'}</small>
          </label>

          <div className="sp-link">
            <input className="form-control" readOnly value={link} aria-label="Test link" onFocus={e => e.target.select()} />
            <button className="btn btn-outline btn-sm" onClick={copy}><Copy size={14} /> Copy link</button>
          </div>
          <a className={`btn btn-whatsapp sp-group${p.is_published ? '' : ' disabled'}`} aria-disabled={!p.is_published}
            href={p.is_published ? `https://wa.me/?text=${encodeURIComponent(messageFor(p))}` : undefined} target="_blank" rel="noreferrer">
            <Users size={16} /> Send to a WhatsApp group
          </a>

          <div className="sp-title">Send to one student</div>
          <div className="sp-filters">
            <div className="sp-search"><Search size={14} /><input className="form-control" placeholder="Name or roll number" value={search} onChange={e => setSearch(e.target.value)} /></div>
            <select className="form-control" aria-label="Class" value={cls} onChange={e => setCls(e.target.value)}>
              <option value="">All classes</option>
              {CLASSES.map(c => <option key={c}>{c}</option>)}
            </select>
            <select className="form-control" aria-label="Test status" value={show} onChange={e => setShow(e.target.value)}>
              <option value="">Any status</option>
              {Object.entries(STATUSES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          {!students ? <div className="op-muted">Loading students…</div> : !rows.length ? <div className="op-muted">No students match.</div> : (
            <ul className="sp-list">
              {rows.map(s => {
                const [phone, whose] = s.phone_student ? [s.phone_student, ''] : s.phone_mother ? [s.phone_mother, 'Mother’s number'] : [s.phone_father, 'Father’s number']
                const url = waLink(phone, messageFor(p, s))
                const st = statusOf(s)
                return (
                  <li key={s.id}>
                    <div className="sp-student">
                      <strong>{s.name}</strong>
                      <small>{[s.roll_number, s.class, url && whose].filter(Boolean).join(' · ')}</small>
                    </div>
                    <span className={`sp-status ${st}`}>{STATUSES[st]}</span>
                    {!url ? <span className="op-muted">No number</span> : p.is_published ? (
                      <a className={`btn btn-sm ${opened[s.id] ? 'btn-outline' : 'btn-whatsapp'}`} href={url} target="_blank" rel="noreferrer" onClick={() => setOpened(o => ({ ...o, [s.id]: true }))}>
                        <MessageCircle size={14} /> {opened[s.id] ? 'Send again' : 'Send'}
                      </a>
                    ) : <button className="btn btn-whatsapp btn-sm" disabled><MessageCircle size={14} /> Send</button>}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="op-muted sp-note">WhatsApp opens with the message ready. Press send there.</p>
        </div>
      </div>
    </div>
  )
}
