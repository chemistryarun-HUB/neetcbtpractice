// Finds each student's batch in the institute's own list by name, because the
// roll numbers there are not the app's. Used by BatchImport.jsx.
import { cleanBatch } from './students'

const words = name => String(name || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').filter(Boolean)

// Letters to change, add or drop to turn a into b; stops counting above 2.
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return prev[b.length]
}

/** 2 = the same name, 1 = close (a middle name more, or a letter or two different), 0 = no. */
export function nameMatch(a, b) {
  const x = words(a), y = words(b)
  if (!x.length || !y.length) return 0
  const jx = x.join(''), jy = y.join('')
  if (jx === jy || [...x].sort().join(' ') === [...y].sort().join(' ')) return 2
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  if (short.length >= 2 && short.every(w => long.includes(w))) return 1
  return x.length >= 2 && y.length >= 2 && jx.length >= 8 && distance(jx, jy) <= 2 ? 1 : 0
}

/**
 * Rows of the list from a sheet given as an array of arrays: looks for the
 * heading row with a batch and a student name. Null when there is none.
 * The institute marks a student who has left with a "-" before the batch.
 */
export function readBatchRows(grid) {
  const text = c => String(c ?? '').trim()
  for (let h = 0; h < Math.min(grid.length, 10); h++) {
    const head = (grid[h] || []).map(c => text(c).toLowerCase())
    const batch = head.findIndex(c => c === 'batch' || c === 'batch name' || c === 'batch code')
    const name = head.findIndex(c => ['student name', 'name', 'name of student'].includes(c))
    if (batch < 0 || name < 0) continue
    const roll = head.findIndex(c => c.startsWith('roll'))
    const father = head.findIndex(c => /^f[_. ]?name$|father/.test(c))
    const seen = new Set()
    return grid.slice(h + 1).map(r => ({ name: text(r[name]), batch: text(r[batch]), roll: text(r[roll]), father: text(r[father]) }))
      .filter(r => {
        const key = [r.name, r.batch, r.roll].join('|')
        return r.name && r.batch && !r.batch.startsWith('-') && !seen.has(key) && seen.add(key)
      })
  }
  return null
}

/**
 * One result per student: { student, rows, batch, sure }. `rows` are the
 * possible lines of the list, `batch` the suggestion ('' when he must choose),
 * and `sure` is true only for the same name in a single batch.
 */
export function matchBatches(students, list, batches = []) {
  const count = {}
  for (const s of students) { const k = words(s.name).sort().join(' '); count[k] = (count[k] || 0) + 1 }
  return students.map(student => {
    const scored = list.map(r => [nameMatch(student.name, r.name), r]).filter(([n]) => n)
    const same = scored.filter(([n]) => n === 2)
    const rows = (same.length ? same : scored).map(([, r]) => ({ ...r, batch: cleanBatch(r.batch, batches) }))
    const options = [...new Set(rows.map(r => r.batch))]
    return {
      student, rows, options,
      batch: options.length === 1 ? options[0] : '',
      sure: same.length > 0 && options.length === 1 && (rows.length === 1 || count[words(student.name).sort().join(' ')] === rows.length),
    }
  })
}
