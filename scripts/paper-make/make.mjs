import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const Q = JSON.parse(fs.readFileSync(dir + 'qids.json', 'utf8'))
const P = [['Redox', 'Redox Reactions', 'Chemistry', 7, 1], ['Locomotion', 'Locomotion and Movement', 'Biology', 217, null],
  ['Neural', 'Neural Control and Coordination', 'Biology', 218, null], ['ChemCoord', 'Chemical Coordination and Integration', 'Biology', 219, null]]
const out = []
for (const [k, TITLE, subject, unit_id, level] of P) {
  const qids = Q[k], res = { title: TITLE, problems: [] }
  const { data, error } = await sb.from('questions').select('id,qid,medium,is_active').in('qid', qids); if (error) throw error
  const by = new Map(data.map(q => [q.qid, q])), ids = []
  for (const qid of qids) { const q = by.get(qid); if (!q || !q.is_active || (q.medium || 'en') !== 'en') res.problems.push(qid); else ids.push(q.id) }
  const { data: old } = await sb.from('online_papers').select('id').eq('title', TITLE); res.existing = old
  if (!res.problems.length && !(old || []).length) {
    const { data: p, error: e2 } = await sb.from('online_papers').insert({ title: TITLE, mode: 'same', medium: 'en', duration_min: ids.length, is_published: false,
      sources: [{ subject, unit_id, level, count: ids.length }], question_ids: ids }).select('id,is_published,question_ids').single()
    if (e2) res.insertError = e2.message; else res.paper = { id: p.id, published: p.is_published, n: p.question_ids.length }
  }
  out.push(res)
}
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(out))
