import { useState } from 'react'
import { cleanBatch } from '../../lib/students'

const NEW = '\u0000new'

/** Picks one of the batches in use, or types the name of a new one. */
export default function BatchField({ value, onChange, batches, label = 'Batch', empty = 'No batch', style }) {
  const [typing, setTyping] = useState(false)
  if (typing) {
    return (
      <div style={{ display: 'flex', gap: '0.35rem', ...style }}>
        <input className="form-control" autoFocus aria-label={`New ${label.toLowerCase()} name`} placeholder="New batch name" maxLength={40}
          value={value} onChange={e => onChange(e.target.value)} onBlur={() => onChange(cleanBatch(value, batches))} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTyping(false); onChange('') }}>Cancel</button>
      </div>
    )
  }
  const options = value && !batches.includes(value) ? [...batches, value] : batches
  return (
    <select className="form-control" aria-label={label} style={style} value={value}
      onChange={e => { if (e.target.value === NEW) { onChange(''); setTyping(true) } else onChange(e.target.value) }}>
      <option value="">{empty}</option>
      {options.map(b => <option key={b} value={b}>{b}</option>)}
      <option value={NEW}>+ New batch…</option>
    </select>
  )
}
