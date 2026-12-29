import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/'; fs.mkdirSync(dir + 'dump', { recursive: true })
const M = {}, N = {}
let n = 0, last = ''
for (;;) {
  const { data, error } = await sb.from('questions').select('qid').gt('qid', last).order('qid').limit(1000)
  if (error) throw error
  if (!data.length) break
  for (const r of data) { const m = /^N([PCB])U(\d\d)(\d+)$/.exec(r.qid || ''); if (m) { const k = m[1] + m[2]; M[k] = Math.max(M[k] || 0, +m[3]); N[k] = (N[k] || 0) + 1 } n++ }
  last = data[data.length - 1].qid
}
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify({ inserted: [], failed: [], bad: [], n, M, N }))
