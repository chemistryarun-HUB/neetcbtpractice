import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, Eye, EyeOff, Undo2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { levelBadge } from '../../lib/constants'
import { ACTIVE_SUBJECTS, courseUnitId, levelsFor, unitsFor } from '../../lib/subjects'
import { MEDIUMS } from '../../lib/neetI18n'
import { DIFFICULTIES, GROUP_NOTES, byGroupOrder, sourceGroup } from '../../lib/sources'

// What a question's row says about it:
//   live    students get it in tests
//   hidden  checked, but taken off by the admin here (review_status 'approved')
//   draft   uploaded and never released, still waiting to be reviewed
const stateOf = r => (r.is_published ? 'live' : r.review_status === 'approved' ? 'hidden' : 'draft')
const PATCH = {
  live: { is_published: true },
  hidden: { is_published: false, review_status: 'approved' },
  draft: { is_published: false, review_status: null },
}
const CHUNK = 150   // ids per update: they travel in the URL
const qs = n => `${n.toLocaleString('en-IN')} question${n === 1 ? '' : 's'}`
const cellKey = (group, diff) => `${group}|${diff}`

async function fetchRows(subject, medium) {
  // Faculty drafts are released from Faculty Review, not from here.
  const query = (columns, opts) => supabase.from('questions').select(columns, opts)
    .eq('subject', subject).eq('medium', medium).eq('is_active', true)
    .or('review_status.is.null,review_status.eq.approved')
  const { count, error } = await query('id', { count: 'exact', head: true })
  if (error) throw error
  const pages = await Promise.all(Array.from({ length: Math.ceil((count || 0) / 1000) }, (_, i) =>
    query('id, unit, level, source, question_tag, difficulty_level, is_published, review_status').order('id').range(i * 1000, i * 1000 + 999)))
  const failed = pages.find(p => p.error)
  if (failed) throw failed.error
  return pages.flatMap(p => p.data || []).map(r => ({
    id: r.id, level: r.level, state: stateOf(r),
    unit: Number(/^Unit\s+(\d+)/i.exec(r.unit || '')?.[1]) || 0,
    group: sourceGroup(r), diff: r.difficulty_level || 'Medium',
  }))
}

const tally = rows => rows.reduce((t, r) => { t[r.state]++; return t }, { live: 0, hidden: 0, draft: 0 })

/**
 * Question Bank > Go Live: choose which questions students get, by source and
 * difficulty. A grid of source × difficulty shows how many questions each box
 * has and how many are live; the admin taps boxes (or a whole row or column)
 * and makes them live, hides them, or shows only them.
 */
export default function GoLive({ initialSubject, initialMedium, initialUnit, onChanged }) {
  const [subject, setSubject] = useState(initialSubject || 'Chemistry')
  const [medium, setMedium] = useState(initialMedium || 'en')
  const [unit, setUnit] = useState(initialUnit || '')
  const [level, setLevel] = useState('')
  const [rows, setRows] = useState(null)
  const [picked, setPicked] = useState(() => new Set())
  const [plan, setPlan] = useState(null)         // the change waiting for a yes
  const [progress, setProgress] = useState(null)
  const [undo, setUndo] = useState(null)         // Map id → state before the last change
  const seq = useRef(0)

  function load() {
    const mine = ++seq.current
    setRows(null)
    fetchRows(subject, medium)
      .then(list => { if (mine === seq.current) setRows(list) })
      .catch(err => { if (mine === seq.current) { toast.error(err.message); setRows([]) } })
  }
  useEffect(() => { load(); setUndo(null) }, [subject, medium])
  useEffect(() => { setPicked(new Set()) }, [subject, medium, unit, level])

  const scope = useMemo(() => (rows || []).filter(r =>
    (!unit || r.unit === Number(unit)) && (!level || r.level === Number(level))), [rows, unit, level])
  const cells = useMemo(() => {
    const m = new Map()
    for (const r of scope) {
      const k = cellKey(r.group, r.diff)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(r)
    }
    return m
  }, [scope])
  const groups = useMemo(() => [...new Set(scope.map(r => r.group))].sort(byGroupOrder), [scope])
  const chosen = useMemo(() => scope.filter(r => picked.has(cellKey(r.group, r.diff))), [scope, picked])
  const total = tally(scope), mine = tally(chosen)

  const units = unitsFor(subject)
  const levels = unit ? levelsFor(subject, Number(unit)) : []
  const unitName = units.find(u => u.id === Number(unit))?.name
  const scopeName = [subject, unit ? `Unit ${unit} ${unitName}` : 'all units',
    level && levelBadge(courseUnitId(subject, Number(unit)), Number(level), { subject })].filter(Boolean).join(' · ')

  const rowKeys = g => DIFFICULTIES.map(d => cellKey(g, d)).filter(k => cells.has(k))
  const colKeys = d => groups.map(g => cellKey(g, d)).filter(k => cells.has(k))
  const allOn = keys => keys.length > 0 && keys.every(k => picked.has(k))
  function toggle(keys) {
    const off = allOn(keys)
    setPicked(prev => {
      const next = new Set(prev)
      keys.forEach(k => (off ? next.delete(k) : next.add(k)))
      return next
    })
  }

  /** kind: 'show' the chosen, 'hide' the chosen, or 'only' the chosen (hide the rest of the scope). */
  function ask(kind) {
    const inChosen = new Set(chosen.map(r => r.id))
    setPlan({
      kind,
      show: kind === 'hide' ? [] : chosen.filter(r => r.state === 'hidden'),
      drafts: kind === 'hide' ? [] : chosen.filter(r => r.state === 'draft'),
      hide: (kind === 'hide' ? chosen : kind === 'only' ? scope.filter(r => !inChosen.has(r.id)) : []).filter(r => r.state === 'live'),
      withDrafts: false,
    })
  }

  // Levels that have live questions now and would have none after the plan:
  // such a level drops off the students' syllabus.
  const emptied = useMemo(() => {
    if (!plan?.hide.length) return []
    const gone = new Set(plan.hide.map(r => r.id))
    const shown = new Set([...plan.show, ...(plan.withDrafts ? plan.drafts : [])].map(r => r.id))
    const left = new Map()
    for (const r of rows) {
      const k = `${r.unit}|${r.level}`
      if (r.state === 'live' && !left.has(k)) left.set(k, 0)
    }
    for (const r of rows) {
      const k = `${r.unit}|${r.level}`
      if (left.has(k) && ((r.state === 'live' && !gone.has(r.id)) || shown.has(r.id))) left.set(k, left.get(k) + 1)
    }
    return [...left].filter(([, n]) => n === 0).map(([k]) => k.split('|').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  }, [plan, rows])

  /** Writes { id → state }; returns false if it stopped part way. */
  async function write(target) {
    const before = new Map(rows.filter(r => target.has(r.id)).map(r => [r.id, r.state]))
    const done = new Map()
    let failed = null
    setProgress({ done: 0, total: target.size })
    for (const state of Object.keys(PATCH)) {
      const ids = [...target].filter(([, s]) => s === state).map(([id]) => id)
      for (let i = 0; i < ids.length && !failed; i += CHUNK) {
        const { data, error } = await supabase.from('questions').update(PATCH[state]).in('id', ids.slice(i, i + CHUNK)).select('id')
        if (error) { failed = error; break }
        for (const { id } of data || []) done.set(id, state)
        setProgress({ done: done.size, total: target.size })
      }
    }
    setRows(list => list.map(r => (done.has(r.id) ? { ...r, state: done.get(r.id) } : r)))
    setProgress(null)
    onChanged?.()
    if (failed || done.size < target.size) {
      toast.error(`Stopped after ${done.size} of ${qs(target.size)}${failed ? `: ${failed.message}` : ''}. Press the button again to finish.`, { duration: 8000 })
    }
    return { ok: !failed && done.size === target.size, before: new Map([...before].filter(([id]) => done.has(id))) }
  }

  async function apply() {
    const target = new Map([
      ...plan.show.map(r => [r.id, 'live']),
      ...(plan.withDrafts ? plan.drafts.map(r => [r.id, 'live']) : []),
      ...plan.hide.map(r => [r.id, 'hidden']),
    ])
    const { ok, before } = await write(target)
    setUndo(before.size ? before : null)
    setPlan(null)
    if (ok) { toast.success('Done. Students see the change the next time they start a test.'); setPicked(new Set()) }
  }

  async function undoLast() {
    const { ok } = await write(undo)
    if (ok) { setUndo(null); toast.success('Last change undone') }
  }

  const showing = plan ? plan.show.length + (plan.withDrafts ? plan.drafts.length : 0) : 0
  const nothing = plan && !showing && !plan.hide.length

  const box = (keys, label) => {
    const list = keys.flatMap(k => cells.get(k) || [])
    if (!list.length) return <td key={label} className="gl-none">–</td>
    const t = tally(list), on = allOn(keys)
    return (
      <td key={label}>
        <button type="button" className={`gl-cell${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(keys)}
          title={`${label}: ${t.live} live, ${t.hidden} hidden, ${t.draft} awaiting review`}>
          {on && <Check size={14} className="gl-tick" />}
          <strong>{list.length.toLocaleString('en-IN')}</strong>
          <span className="gl-bar"><i style={{ width: `${(100 * t.live) / list.length}%` }} /></span>
          <small className={t.live === list.length ? 'all' : t.live ? 'some' : 'zero'}>
            {t.live === list.length ? 'All live' : t.live ? `${t.live.toLocaleString('en-IN')} live` : t.draft === list.length ? 'Draft' : 'Hidden'}
          </small>
        </button>
      </td>
    )
  }

  return (
    <div className="card gl">
      <div className="gl-filters">
        <select className="form-control" aria-label="Subject" value={subject} onChange={e => { setSubject(e.target.value); setUnit(''); setLevel('') }}>
          {ACTIVE_SUBJECTS.map(s => <option key={s}>{s}</option>)}
        </select>
        <select className="form-control" aria-label="Medium" value={medium} onChange={e => setMedium(e.target.value)}>
          {MEDIUMS.map(m => <option key={m.id} value={m.id}>{m.id === 'gu' ? 'Gujarati' : 'English'}</option>)}
        </select>
        <select className="form-control gl-unit" aria-label="Unit" value={unit} onChange={e => { setUnit(e.target.value); setLevel('') }}>
          <option value="">All units</option>
          {units.map(u => <option key={u.id} value={u.id}>Unit {u.id} · {u.name}</option>)}
        </select>
        {levels.length > 1 && (
          <select className="form-control" aria-label="Level" value={level} onChange={e => setLevel(e.target.value)}>
            <option value="">All levels</option>
            {levels.map(l => <option key={l.id} value={l.id}>Level {l.id}: {l.name}</option>)}
          </select>
        )}
        {rows && (
          <div className="gl-total">
            <b className="live">{total.live.toLocaleString('en-IN')} live</b>
            {total.hidden > 0 && <b className="hidden">{total.hidden.toLocaleString('en-IN')} hidden</b>}
            {total.draft > 0 && <b className="draft">{total.draft.toLocaleString('en-IN')} awaiting review</b>}
          </div>
        )}
      </div>

      {!rows ? <div className="empty-state">Loading questions…</div> : !groups.length ? <div className="empty-state">No questions here yet.</div> : (
        <div className="gl-scroll">
          <table className="gl-grid">
            <thead>
              <tr>
                <th>Source</th>
                {DIFFICULTIES.map(d => (
                  <th key={d}><button type="button" className={`gl-head ${d.toLowerCase()}${allOn(colKeys(d)) ? ' on' : ''}`} disabled={!colKeys(d).length} onClick={() => toggle(colKeys(d))} title={`Select all ${d} questions`}>{d}</button></th>
                ))}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(g => (
                <tr key={g}>
                  <th scope="row">
                    <button type="button" className={`gl-src${allOn(rowKeys(g)) ? ' on' : ''}`} onClick={() => toggle(rowKeys(g))} title={`Select all ${g} questions`}>{g}{GROUP_NOTES[g] && <small>{GROUP_NOTES[g]}</small>}</button>
                  </th>
                  {DIFFICULTIES.map(d => box([cellKey(g, d)].filter(k => cells.has(k)), `${g}, ${d}`))}
                  {box(rowKeys(g), `${g}, total`)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="gl-actions">
        {!chosen.length ? (
          <span className="gl-hint">Tap a box to select it. Tap a source name for its whole row, or Easy / Medium / Hard for the whole column.</span>
        ) : (
          <>
            <span className="gl-chosen"><strong>{qs(chosen.length)} selected</strong> {mine.live} live · {mine.hidden + mine.draft} not live
              <button type="button" onClick={() => setPicked(new Set())}>Clear</button></span>
            <button className="btn btn-success btn-sm" disabled={!!progress || !(mine.hidden + mine.draft)} onClick={() => ask('show')}><Eye size={15} /> Make live</button>
            <button className="btn btn-outline btn-sm" disabled={!!progress || !mine.live} onClick={() => ask('hide')}><EyeOff size={15} /> Hide</button>
            <button className="btn btn-primary btn-sm" disabled={!!progress} onClick={() => ask('only')} title="Make these live and hide everything else in this list">Show only these</button>
          </>
        )}
        {undo && <button className="btn btn-ghost btn-sm gl-undo" disabled={!!progress} onClick={undoLast}><Undo2 size={15} /> {progress && !plan ? 'Undoing…' : 'Undo last change'}</button>}
      </div>

      {plan && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => !progress && setPlan(null)}>
          <div className="modal gl-confirm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">{plan.kind === 'show' ? 'Make these questions live?' : plan.kind === 'hide' ? 'Hide these questions?' : 'Show only these questions?'}</div>
            <div className="modal-body">
              <p className="gl-where">{scopeName}</p>
              {plan.kind === 'only' && mine.live > 0 && <p className="gl-line show"><Check size={16} /> {qs(mine.live)} will stay live</p>}
              {showing > 0 && <p className="gl-line show"><Eye size={16} /> {qs(showing)} will go live for students</p>}
              {plan.hide.length > 0 && <p className="gl-line hide"><EyeOff size={16} /> {qs(plan.hide.length)} will be hidden from students</p>}
              {nothing && !plan.drafts.length && <p>Nothing to change: this is already how students see it.</p>}
              {plan.drafts.length > 0 && (
                <label className="gl-drafts">
                  <input type="checkbox" checked={plan.withDrafts} disabled={!!progress} onChange={e => setPlan(p => ({ ...p, withDrafts: e.target.checked }))} />
                  <span>Also make live {qs(plan.drafts.length)} still <strong>awaiting review</strong></span>
                </label>
              )}
              {emptied.length > 0 && (
                <p className="gl-warn">
                  {emptied.length === 1 ? 'This level' : `These ${emptied.length} levels`} will have no live questions left, so students will not see {emptied.length === 1 ? 'it' : 'them'}:{' '}
                  {emptied.slice(0, 8).map(([u, l]) => `Unit ${u} ${levelBadge(courseUnitId(subject, u), l, { subject })}`).join(', ')}{emptied.length > 8 ? ` and ${emptied.length - 8} more` : ''}.
                </p>
              )}
              {plan.hide.length > 0 && <p className="op-muted">Hidden questions stay in the question bank and past results. They are left out of new tests and the Mistake Copy until you make them live again.</p>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost btn-sm" disabled={!!progress} onClick={() => setPlan(null)}>Cancel</button>
              <button className={`btn btn-sm ${plan.kind === 'hide' ? 'btn-danger' : 'btn-success'}`} disabled={!!progress || nothing} onClick={apply}>
                {progress ? `Saving ${progress.done} of ${progress.total}…` : plan.kind === 'show' ? `Make ${showing} live` : plan.kind === 'hide' ? `Hide ${plan.hide.length}` : 'Yes, show only these'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
