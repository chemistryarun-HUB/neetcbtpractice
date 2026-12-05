import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { insert, move } = JSON.parse(fs.readFileSync('scripts/chem-upload/payload.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const res = { inserted: [], moved: [], skipped: [], failed: [] }
const { data: ex } = await sb.from('questions').select('qid').in('qid', insert.map(r => r.qid))
const exists = new Set((ex || []).map(r => r.qid))
for (const r of insert) {
  if (exists.has(r.qid)) { res.skipped.push([r.qid, 'exists']); continue }
  const { error } = await sb.from('questions').insert(r)
  error ? res.failed.push([r.qid, error.message]) : res.inserted.push(r.qid)
}
const { data: before } = await sb.from('questions').select('*').in('qid', move)
fs.writeFileSync('scripts/chem-upload/dump/move-backup.json', JSON.stringify(before, null, 1))
for (const r of before) {
  if (r.is_published || r.level_locked) { res.skipped.push([r.qid, 'published/locked']); continue }
  const { error } = await sb.from('questions').update({ level: 7, topic: 'Complete Chapter Test' }).eq('qid', r.qid)
  error ? res.failed.push([r.qid, error.message]) : res.moved.push(r.qid)
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.inserted.length, res.moved.length, res.skipped.length, res.failed.length)
