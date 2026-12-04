import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const res = { masterUpd: [], masterIns: [], oldSrc: [], skipped: [], failed: [] }
const pad = n => 'NCU13' + String(n).padStart(3, '0')
const src = n => `JEE MTG Org Basics Q.${n}`
const { data: m } = await sb.from('questions').select('*').gte('qid', 'NCU13046').lte('qid', 'NCU13108')
const { data: olds } = await sb.from('questions').select('*').like('source', 'JEE MTG Org Basics Q.%').not('qid', 'like', 'NCU13%')
fs.writeFileSync('scripts/chem-upload/dump/backup.json', JSON.stringify({ m, olds }, null, 1))
const by = Object.fromEntries(m.map(r => [r.qid, r]))
for (let n = 87; n >= 46; n--) {
  const s = by[pad(n)]; if (!s) { res.skipped.push([pad(n), 'no master']); continue }
  const t = pad(n + 21)
  const row = { ...s }; delete row.id; delete row.created_at; row.qid = t; row.source = src(n + 21)
  try {
    if (by[t]) { const u = { ...row }; delete u.qid
      const { error } = await sb.from('questions').update(u).eq('qid', t); if (error) throw error; res.masterUpd.push(t) }
    else { const { error } = await sb.from('questions').insert(row); if (error) throw error; res.masterIns.push(t) }
  } catch (e) { res.failed.push([t, e.message]) }
}
// NCU13046-066 now stale: mark source to book number, will be rewritten in review
for (let n = 46; n <= 66; n++) if (by[pad(n)]) {
  const { error } = await sb.from('questions').update({ source: src(n), question: '[PENDING: book Q' + n + ' to be filled]' }).eq('qid', pad(n))
  if (error) res.failed.push([pad(n), error.message])
}
for (const r of olds) {
  const k = +r.source.match(/Q\.(\d+)$/)?.[1]
  if (!(k >= 46 && k <= 87)) continue
  if (r.source_locked) { res.skipped.push([r.qid, 'source_locked']); continue }
  const { error } = await sb.from('questions').update({ source: src(k + 21) }).eq('qid', r.qid)
  if (error) res.failed.push([r.qid, error.message]); else res.oldSrc.push([r.qid, k, k + 21])
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res).slice(0, 2000))
