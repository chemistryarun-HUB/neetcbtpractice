// Read-only: which sources and difficulties exist, for the source/difficulty picker.
import { createClient } from '@supabase/supabase-js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const rows = []
for (let f = 0; ; f += 1000) {
  const { data, error } = await sb.from('questions').select('id, subject, medium, unit, level, source, difficulty_level, is_published, is_active, review_status').order('id').range(f, f + 999)
  if (error) throw error
  rows.push(...data); if (data.length < 1000) break
}
console.log('ROWS', rows.length)
const tally = (k, f) => { const m = {}; for (const r of rows) { const x = f(r); m[x] = (m[x] || 0) + 1 } console.log(k, JSON.stringify(m)) }
tally('DIFF', r => r.difficulty_level); tally('STATE', r => `${r.is_active}/${r.is_published}/${r.review_status}`); tally('SUBJ', r => `${r.subject}/${r.medium}`)
const m = {}
for (const r of rows) {
  const k = `${r.subject}|${(r.source || '').replace(/[\s,·-]*Q\.?\s*(?:No\.?\s*)?[0-9][0-9A-Za-z.()\-/]*\s*$/i, '').replace(/\d+/g, '#')}`
  m[k] = m[k] || [0, r.source]; m[k][0]++
}
for (const [k, v] of Object.entries(m).sort((a, b) => b[1][0] - a[1][0])) console.log('SRC', v[0], k, '=>', v[1])
const u = rows.filter(r => r.subject === 'Chemistry' && r.medium === 'en' && /^Unit 14 /.test(r.unit))
const c = {}; for (const r of u) { const k = [r.level, (r.source || '').replace(/[\s,·-]*Q\.?.*$/i, ''), r.difficulty_level, r.is_published, r.is_active].join('~'); c[k] = (c[k] || 0) + 1 }
console.log('U14', JSON.stringify(c))
