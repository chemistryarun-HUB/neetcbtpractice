import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/', P = JSON.parse(fs.readFileSync(dir + 'qids.json')), out = []
const TITLE = 'Electron Displacement Effects: Revision'
for (const { sid, qids } of P) {
  const res = { problems: [] }
  const { data, error } = await sb.from('questions').select('id,qid,medium,is_active').in('qid', qids); if (error) throw error
  const by = new Map(data.map(q => [q.qid, q])), ids = []
  for (const qid of qids) { const q = by.get(qid); if (!q || !q.is_active) res.problems.push(qid); else ids.push(q.id) }
  if (!res.problems.length) {
    const { data: p, error: e2 } = await sb.from('online_papers').insert({ title: TITLE, mode: 'same', medium: 'en', duration_min: ids.length, is_published: false,
      sources: [{ subject: 'Chemistry', unit_id: 23, level: null, count: ids.length }], question_ids: ids, student_ids: [sid] }).select('id,question_ids,student_ids').single()
    if (e2) res.err = e2.message; else res.paper = { id: p.id, n: p.question_ids.length, students: p.student_ids.length }
  }
  out.push(res)
}
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(out))
