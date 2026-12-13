import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { insert, upd } = JSON.parse(fs.readFileSync('scripts/chem-upload/payload.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const res = { inserted: [], skipped: [], updated: [], failed: [] }
for (const r of insert) {
  const { data: ex } = await sb.from('questions').select('qid').eq('qid', r.qid)
  if (ex && ex.length) { res.skipped.push(r.qid); continue }
  const { error } = await sb.from('questions').insert(r)
  if (error) res.failed.push([r.qid, error.message]); else res.inserted.push(r.qid)
}
// only deactivate an old row once its new copy exists
const ok = new Set(res.inserted.concat(res.skipped))
const moved = { NCU04196: 'NCU07394', NCU04228: 'NCU07395', NCU04243: 'NCU07396', NCU04247: 'NCU07397', NCU04262: 'NCU07398', NCU04395: 'NCU07399', NCU04264: 'NCU06655', NCU04393: 'NCU10550' }
for (const [qid, f] of Object.entries(upd)) {
  if (moved[qid] && !ok.has(moved[qid])) { res.failed.push([qid, 'new copy missing']); continue }
  const { data, error } = await sb.from('questions').update(f).eq('qid', qid).select('qid')
  if (error || !data.length) res.failed.push([qid, error ? error.message : 'no row']); else res.updated.push(qid)
}
const ids = insert.map(r => r.qid).concat(Object.keys(upd))
const { data: after } = await sb.from('questions').select('qid,source,unit,level,is_published,is_active').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/after.json', JSON.stringify(after, null, 1))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res))
