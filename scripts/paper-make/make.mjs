import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const { chem, phy } = JSON.parse(fs.readFileSync(dir + 'qids.json', 'utf8'))
const qids = [...chem, ...phy]
const PID = 'a374a5dc-b489-40da-b9cb-ab9e0ccc2d42'
const res = { problems: [] }
const { data, error } = await sb.from('questions').select('id,qid,medium,is_active').in('qid', qids)
if (error) throw error
const by = new Map(data.map(q => [q.qid, q]))
const ids = []
for (const qid of qids) { const q = by.get(qid); if (!q || !q.is_active || (q.medium || 'en') !== 'en') res.problems.push(qid); else ids.push(q.id) }
const { data: att } = await sb.from('online_paper_attempts').select('id').eq('paper_id', PID)
res.attempts = (att || []).length
if (!res.problems.length && !res.attempts) {
  const { data: p, error: e2 } = await sb.from('online_papers').update({
    duration_min: ids.length,
    sources: [{ subject: 'Chemistry', unit_id: 10, level: null, count: chem.length }, { subject: 'Physics', unit_id: 114, level: null, count: phy.length }],
    question_ids: ids,
  }).eq('id', PID).select('id,is_published,question_ids').single()
  if (e2) res.err = e2.message; else res.paper = { published: p.is_published, n: p.question_ids.length }
}
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(res))
