import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
// Aggregate counts only: no student ids or names leave the database.
const agg = {}
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb.from('test_attempts').select('student_id,unit_id,level,submitted').range(from, from + 999)
  if (error) throw error
  for (const r of data) {
    if (r.unit_id == null || r.unit_id >= 100) continue
    const k = r.unit_id
    agg[k] ??= { attempts: 0, submitted: 0, students: new Set(), levels: {} }
    const a = agg[k]; a.attempts++; if (r.submitted) a.submitted++; a.students.add(r.student_id)
    a.levels[r.level] ??= { attempts: 0, students: new Set() }
    a.levels[r.level].attempts++; a.levels[r.level].students.add(r.student_id)
  }
  if (data.length < 1000) break
}
const out = {}
for (const [u, a] of Object.entries(agg)) out[u] = { attempts: a.attempts, submitted: a.submitted, students: a.students.size, levels: Object.fromEntries(Object.entries(a.levels).map(([l, v]) => [l, { attempts: v.attempts, students: v.students.size }])) }
fs.writeFileSync('scripts/chem-upload/dump/attempt-counts.json', JSON.stringify(out, null, 1))
console.log('RESULT')
