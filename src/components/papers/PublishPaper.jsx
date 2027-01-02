import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Search, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { batchesOf, CLASSES, fetchActiveStudents, yearOptions } from '../../lib/students'
import { mediumLabel } from '../../lib/neetI18n'
import { AUDIENCE_SQL, LINK_ONLY, audienceMode, paperIsFor } from '../../lib/audience'

/**
 * Asks who a practice paper is for, then publishes it. On a paper that is
 * already published it only changes who can see it.
 *   table  'online_papers' | 'practice_papers' (OMR)
 */
export default function PublishPaper({ paper, table, onClose, onDone }) {
  const online = table === 'online_papers'
  const publishedField = online ? 'is_published' : 'is_active'
  const published = paper[publishedField]
  // The columns are missing until the setup SQL has run; choices that need them wait for it.
  const canClass = 'class_filter' in paper
  const canStudents = 'student_ids' in paper

  const [mode, setMode] = useState(audienceMode(paper))
  const [cls, setCls] = useState(paper.class_filter === LINK_ONLY ? '' : paper.class_filter || '')
  const [year, setYear] = useState(paper.target_year || '')
  const [picked, setPicked] = useState(() => new Set(paper.student_ids || []))
  const [students, setStudents] = useState(null)
  const [search, setSearch] = useState('')
  const [listClass, setListClass] = useState('')
  const [listBatch, setListBatch] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchActiveStudents('id, name, roll_number, class, batch, medium, neet_year, is_active')
      .then(setStudents)
      .catch(err => { toast.error(err.message); setStudents([]) })
  }, [])

  const audience = {
    class_filter: mode === 'class' ? cls || null : mode === 'link' ? LINK_ONLY : null,
    target_year: mode === 'class' ? year || null : null,
    student_ids: mode === 'students' ? [...picked] : null,
  }
  const reach = (students || []).filter(s => paperIsFor({ medium: paper.medium, ...audience }, s)).length
  const q = search.trim().toLowerCase()
  const rows = (students || []).filter(s => (!paper.medium || (s.medium || 'en') === paper.medium || picked.has(s.id))
    && (!listClass || s.class === listClass)
    && (!listBatch || s.batch === listBatch)
    && (!q || s.name.toLowerCase().includes(q) || String(s.roll_number).toLowerCase().includes(q)))
  const allShown = rows.length > 0 && rows.every(s => picked.has(s.id))
  const ready = mode === 'class' ? !!(cls || year) : mode === 'students' ? picked.size > 0 : true

  function pick(ids, on) {
    setPicked(prev => {
      const next = new Set(prev)
      ids.forEach(id => (on ? next.add(id) : next.delete(id)))
      return next
    })
  }

  async function save() {
    const patch = { [publishedField]: true }
    if (canClass) { patch.class_filter = audience.class_filter; patch.target_year = audience.target_year }
    if (canStudents) patch.student_ids = audience.student_ids
    setBusy(true)
    const { error } = await supabase.from(table).update(patch).eq('id', paper.id)
    setBusy(false)
    if (error) { toast.error(error.message); return }
    toast.success(mode === 'link' ? 'Published: now share the link' : published ? 'Saved' : 'Published: students can see it now')
    onDone(patch)
  }

  const count = students ? `${reach} student${reach === 1 ? '' : 's'}` : '…'
  const choices = [
    ['all', paper.medium ? `All ${mediumLabel(paper.medium)} medium students` : 'All students', 'Every student sees it on their dashboard.', true],
    ['class', 'A class', 'Only students of the class or target year you choose.', canClass],
    ['students', 'Chosen students', 'Only the students you tick.', canStudents],
    ...(online ? [['link', 'Only students with the link', 'Not on any dashboard. Any of your students who opens the link can take it.', true]] : []),
  ]

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Publish paper" onClick={onClose}>
      <div className="modal pb-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span>{published ? 'Change who can see' : 'Publish'}: {online ? paper.title : paper.name}</span>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div className="pb-ask">Who should see this paper?</div>
          {choices.map(([id, label, hint, available]) => (
            <div key={id} className={`pb-choice${mode === id ? ' active' : ''}`}>
              <label className={available ? '' : 'off'}>
                <input type="radio" name="audience" checked={mode === id} disabled={!available} onChange={() => setMode(id)} />
                <span><strong>{label}</strong><small>{available ? hint : `Needs a one-time setup: run ${AUDIENCE_SQL} in Supabase.`}</small></span>
              </label>

              {mode === id && id === 'class' && (
                <div className="pb-row">
                  <select className="form-control" aria-label="Class" value={cls} onChange={e => setCls(e.target.value)}>
                    <option value="">Any class</option>
                    {CLASSES.map(c => <option key={c}>{c}</option>)}
                  </select>
                  <select className="form-control" aria-label="Target year" value={year} onChange={e => setYear(e.target.value)}>
                    <option value="">Any target year</option>
                    {yearOptions(year).map(y => <option key={y} value={y}>Target {y}</option>)}
                  </select>
                </div>
              )}

              {mode === id && id === 'students' && (
                <>
                  <div className="pb-row">
                    <div className="sp-search"><Search size={14} /><input className="form-control" placeholder="Name or roll number" value={search} onChange={e => setSearch(e.target.value)} /></div>
                    <select className="form-control" aria-label="Show class" value={listClass} onChange={e => setListClass(e.target.value)}>
                      <option value="">All classes</option>
                      {CLASSES.map(c => <option key={c}>{c}</option>)}
                    </select>
                    {batchesOf(students).length > 0 && (
                      <select className="form-control" aria-label="Show batch" value={listBatch} onChange={e => setListBatch(e.target.value)}>
                        <option value="">All batches</option>
                        {batchesOf(students).map(b => <option key={b}>{b}</option>)}
                      </select>
                    )}
                  </div>
                  {!students ? <div className="op-muted pb-pad">Loading students…</div> : !rows.length ? <div className="op-muted pb-pad">No students match.</div> : (
                    <>
                      <label className="pb-all">
                        <input type="checkbox" checked={allShown} onChange={e => pick(rows.map(s => s.id), e.target.checked)} />
                        Select all {rows.length} shown <span>{picked.size} selected</span>
                      </label>
                      <ul className="sp-list pb-list">
                        {rows.map(s => (
                          <li key={s.id}>
                            <label>
                              <input type="checkbox" checked={picked.has(s.id)} onChange={e => pick([s.id], e.target.checked)} />
                              <span className="sp-student"><strong>{s.name}</strong><small>{[s.roll_number, s.class, s.batch].filter(Boolean).join(' · ')}</small></span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
        <div className="modal-footer pb-foot">
          <span className="op-muted">{!ready ? (mode === 'class' ? 'Choose a class or a target year' : 'Tick at least one student') : mode === 'link' ? 'Share the link after publishing' : `${count} will see it`}</span>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary btn-sm" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : published ? 'Save' : 'Publish'}</button>
        </div>
      </div>
    </div>
  )
}
