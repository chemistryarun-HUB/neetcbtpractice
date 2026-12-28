import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const qids = JSON.parse(fs.readFileSync(dir + 'qids.json', 'utf8'))
const TITLE = 'p-Block: Compounds of Group 13 & 14'
const res = { title: TITLE, problems: [], rows: [] }
const { data, error } = await sb.from('questions').select('id,qid,subject,unit,level,medium,is_active,is_published,review_status,difficulty_level').in('qid', qids)
if (error) throw error
const by = new Map(data.map(q => [q.qid, q]))
for (const qid of qids) {
  const q = by.get(qid)
  if (!q) { res.problems.push([qid, 'not found']); continue }
  if (!q.is_active) res.problems.push([qid, 'inactive'])
  if ((q.medium || 'en') !== 'en') res.problems.push([qid, 'medium ' + q.medium])
  res.rows.push({ qid, id: q.id, unit: q.unit, level: q.level, pub: q.is_published, rs: q.review_status, diff: q.difficulty_level })
}
const { data: old } = await sb.from('online_papers').select('id,title,is_published').eq('title', TITLE)
res.existing = old
if (!res.problems.length && !(old || []).length && res.rows.length === 50) {
  const { data: p, error: e2 } = await sb.from('online_papers').insert({
    title: TITLE, mode: 'same', medium: 'en', duration_min: 50, is_published: false,
    sources: [{ subject: 'Chemistry', unit_id: 10, level: null, count: 50 }],
    question_ids: res.rows.map(r => r.id),
  }).select('id,title,is_published,question_ids').single()
  if (e2) res.insertError = e2.message
  else res.paper = { id: p.id, title: p.title, published: p.is_published, n: p.question_ids.length }
}
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(res, null, 1))
