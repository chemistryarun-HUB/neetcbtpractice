import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { data: rows, error } = await sb.from('questions').select('*').like('qid', 'NCU15%').like('source', 'JEE MTG Halo%')
if (error) throw error
const res = { total: rows.length, published: [], skipped: [], failed: [], q180: rows.find(r => r.qid === 'NCU15543') }
for (const r of rows) {
  if (r.qid === 'NCU15543') { res.skipped.push([r.qid, 'Q180 held']); continue }
  if (r.is_published) continue
  const { error } = await sb.from('questions').update({ is_published: true }).eq('qid', r.qid)
  if (error) res.failed.push([r.qid, error.message]); else res.published.push(r.qid)
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.total, res.published.length, res.failed.length)
