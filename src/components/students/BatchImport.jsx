import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import toast from 'react-hot-toast'
import { Upload, X } from 'lucide-react'
import { matchBatches, readBatchRows } from '../../lib/batchMatch'
import { saveBatch } from '../../lib/students'

/** Fills batches from the institute's Excel list, matched by student name. Nothing is saved before "Save batches". */
export default function BatchImport({ students, batches, onClose, onDone }) {
  const [list, setList] = useState(null)
  const [choice, setChoice] = useState({})   // student id → { on, batch }, only where the admin changed it
  const [busy, setBusy] = useState(false)

  const results = useMemo(() => (list ? matchBatches(students.filter(s => s.is_active !== false), list, batches) : []), [list, students, batches])
  const found = results.filter(r => r.rows.length)
  const groups = [
    ['Same name', 'Found once in the list. Already ticked.', found.filter(r => r.sure)],
    ['Please check', 'The name is a little different, or is there more than once. Tick the right ones.', found.filter(r => !r.sure)],
  ]
  const missing = results.filter(r => !r.rows.length)
  const of = r => ({ on: r.sure, batch: r.batch, ...choice[r.student.id] })
  const toSave = found.filter(r => of(r).on && of(r).batch && of(r).batch !== r.student.batch)
  const change = (r, patch) => setChoice(c => ({ ...c, [r.student.id]: { ...of(r), ...patch } }))

  async function choose(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      // The institute's result workbook has many tabs; "Student data" is the list.
      const names = [...wb.SheetNames].sort((a, b) => /student data/i.test(b) - /student data/i.test(a))
      for (const n of names) {
        const rows = readBatchRows(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }))
        if (rows?.length) { setList(rows); setChoice({}); return }
      }
      toast.error('No list found. The file needs the columns "Student Name" and "Batch".')
    } catch (err) { toast.error(err.message) }
  }

  async function save() {
    setBusy(true)
    try {
      const byBatch = {}
      for (const r of toSave) (byBatch[of(r).batch] ||= []).push(r.student.id)
      for (const [batch, ids] of Object.entries(byBatch)) await saveBatch(ids, batch)
      toast.success(`Batch saved for ${toSave.length} student${toSave.length === 1 ? '' : 's'}`)
      onDone()
    } catch (err) { toast.error(err.message); setBusy(false) }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Batches from Excel">
      <div className="modal pb-modal" style={{ maxWidth: 860 }}>
        <div className="modal-header">
          <span>Batches from Excel</span>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body">
          {!list ? (
            <>
              <div>Choose an Excel file with the columns <strong>Student Name</strong> and <strong>Batch</strong>. Students are matched by name, and you see the result before anything is saved.</div>
              <label className="btn btn-primary" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>
                <Upload size={16} /> Choose Excel file
                <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={choose} />
              </label>
            </>
          ) : (
            <>
              {groups.map(([title, hint, rows]) => rows.length > 0 && (
                <div key={title}>
                  <div style={{ fontWeight: 700 }}>{title} ({rows.length})</div>
                  <div className="text-muted" style={{ fontSize: '0.8125rem', marginBottom: '0.4rem' }}>{hint}</div>
                  <div className="table-wrap" style={{ border: '1px solid var(--gray-200)', borderRadius: 8 }}>
                    <table>
                      <thead><tr><th style={{ width: 36 }}></th><th>Student in the app</th><th>In the Excel list</th><th style={{ width: 170 }}>Batch</th></tr></thead>
                      <tbody>
                        {rows.map(r => {
                          const c = of(r), s = r.student
                          return (
                            <tr key={s.id}>
                              <td><input type="checkbox" aria-label={`Use batch for ${s.name}`} checked={c.on && !!c.batch} disabled={!c.batch} onChange={e => change(r, { on: e.target.checked })} /></td>
                              <td><strong>{s.name}</strong><div className="text-muted" style={{ fontSize: '0.75rem' }}>{[s.roll_number, s.class, s.batch && `now ${s.batch}`].filter(Boolean).join(' · ')}</div></td>
                              <td style={{ fontSize: '0.8125rem' }}>{r.rows.slice(0, 5).map((x, i) => <div key={i}>{x.name}{x.father && ` (father: ${x.father})`} · {x.batch}</div>)}{r.rows.length > 5 && <div>and {r.rows.length - 5} more</div>}</td>
                              <td>
                                {r.options.length === 1 ? <strong>{c.batch}</strong> : (
                                  <select className="form-control" aria-label={`Batch for ${s.name}`} value={c.batch} onChange={e => change(r, { batch: e.target.value, on: !!e.target.value })}>
                                    <option value="">Choose</option>
                                    {r.options.map(b => <option key={b}>{b}</option>)}
                                  </select>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              {missing.length > 0 && (
                <details>
                  <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Not in the list ({missing.length})</summary>
                  <div className="text-muted" style={{ fontSize: '0.8125rem', margin: '0.3rem 0' }}>Their batch does not change. Set it by hand in the Student List.</div>
                  <div style={{ fontSize: '0.8125rem' }}>{missing.map(r => `${r.student.name} (${r.student.roll_number})`).join(', ')}</div>
                </details>
              )}
            </>
          )}
        </div>
        <div className="modal-footer pb-foot">
          <span className="op-muted">{list ? `${list.length} names in the file` : ''}</span>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          {list && <button className="btn btn-primary" disabled={busy || !toSave.length} onClick={save}>{busy ? 'Saving…' : `Save batches (${toSave.length})`}</button>}
        </div>
      </div>
    </div>
  )
}
