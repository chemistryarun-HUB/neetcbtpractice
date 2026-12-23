// Read-only: how the six source groups split the bank.
import { createClient } from '@supabase/supabase-js'
import { sourceGroup, splitSource } from '../../src/lib/sources.js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const rows = []
for (let f = 0; ; f += 1000) {
  const { data, error } = await sb.from('questions').select('id, subject, source, question_tag').order('id').range(f, f + 999)
  if (error) throw error
  rows.push(...data); if (data.length < 1000) break
}
const c = {}, d = {}
for (const r of rows) {
  const g = sourceGroup(r); const k = `${r.subject} ${g}`; c[k] = (c[k] || 0) + 1
  const n = `${g} <= ${splitSource(r.source).book.replace(/\d+/g, '#')} || ${(r.question_tag || '').replace(/\d+/g, '#')}`; d[n] = (d[n] || 0) + 1
}
console.log('GROUPS', JSON.stringify(c))
for (const [k, v] of Object.entries(d).sort((a, b) => b[1] - a[1])) if (v > 25 || k.startsWith('Other')) console.log('MAP', v, k)
