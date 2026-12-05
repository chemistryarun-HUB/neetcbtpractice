import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const L = JSON.parse(fs.readFileSync('scripts/chem-upload/levels.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { data: before } = await sb.from('questions').select('qid,level,topic,level_locked,is_published').in('qid', Object.keys(L))
const { data: q16 } = await sb.from('questions').select('*').eq('qid', 'NCU16511')
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify({ before, q16 }, null, 1))
const res = { updated: 0, skipped: [], failed: [], q16: null }
for (const r of before) {
  if (r.level_locked) { res.skipped.push(r.qid); continue }
  const { error } = await sb.from('questions').update(L[r.qid]).eq('qid', r.qid)
  error ? res.failed.push([r.qid, error.message]) : res.updated++
}
const r = q16[0]
res.q16 = { co: r.correct_option, o1: r.option1, o2: r.option2, pub: r.is_published }
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
