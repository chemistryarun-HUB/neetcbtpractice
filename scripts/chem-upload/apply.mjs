import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const fix = JSON.parse(fs.readFileSync('scripts/chem-upload/fix.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const res = { done: [], skip: [], fail: [] }
for (const [qid, [from, to]] of Object.entries(fix)) {
  const { data: [r] } = await sb.from('questions').select('*').eq('qid', qid)
  if (!r || r.source !== from) { res.skip.push([qid, r?.source]); continue }
  const u1 = { source: to, source_locked: false }
  let { error } = await sb.from('questions').update(u1).eq('qid', qid)
  if (error) { res.fail.push([qid, error.message]); continue }
  ;({ error } = await sb.from('questions').update({ source_locked: r.source_locked }).eq('qid', qid))
  if (error) { res.fail.push([qid, 'relock ' + error.message]); continue }
  const { data: [n] } = await sb.from('questions').select('*').eq('qid', qid)
  res.done.push([qid, n.source, n.source_locked, n.content_locked === r.content_locked, n.is_published === r.is_published])
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res))
console.log(JSON.stringify(res))
