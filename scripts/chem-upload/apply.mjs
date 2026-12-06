import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { data: before, error: e0 } = await sb.from('questions').select('qid,is_published').gte('qid', 'NCU08181').lte('qid', 'NCU08534')
if (e0) throw e0
fs.writeFileSync('scripts/chem-upload/dump/publish-backup.json', JSON.stringify(before, null, 1))
const res = { published: [], already: [], failed: [] }
for (const r of before) {
  if (r.is_published) { res.already.push(r.qid); continue }
  const { error } = await sb.from('questions').update({ is_published: true }).eq('qid', r.qid)
  error ? res.failed.push([r.qid, error.message]) : res.published.push(r.qid)
}
const { data: after } = await sb.from('questions').select('qid,is_published').like('qid', 'NCU08%')
res.total = after.length; res.live = after.filter(x => x.is_published).length
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.published.length, res.already.length, res.failed.length, res.live, res.total)
