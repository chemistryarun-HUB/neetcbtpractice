import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const Q = JSON.parse(fs.readFileSync(dir + 'qids.json', 'utf8'))
const P = [['Redox', '0974a7af-3cf1-4cc3-9137-496ff4c3e46e'], ['Neural', '085a88a1-e518-4ee7-9be7-2b02f1132595']]
const out = []
for (const [k, id] of P) {
  const qids = Q[k], res = { k, problems: [] }
  const { data, error } = await sb.from('questions').select('id,qid,medium,is_active').in('qid', qids); if (error) throw error
  const by = new Map(data.map(q => [q.qid, q])), ids = []
  for (const qid of qids) { const q = by.get(qid); if (!q || !q.is_active || (q.medium || 'en') !== 'en') res.problems.push(qid); else ids.push(q.id) }
  const { data: p0 } = await sb.from('online_papers').select('id,is_published,sources').eq('id', id).single()
  if (!res.problems.length && p0 && !p0.is_published) {
    const src = p0.sources.map(s => ({ ...s, count: ids.length }))
    const { data: p, error: e2 } = await sb.from('online_papers').update({ question_ids: ids, sources: src }).eq('id', id).select('id,is_published,question_ids').single()
    if (e2) res.err = e2.message; else res.paper = { id: p.id, published: p.is_published, n: p.question_ids.length }
  } else res.skip = p0
  out.push(res)
}
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(out))
