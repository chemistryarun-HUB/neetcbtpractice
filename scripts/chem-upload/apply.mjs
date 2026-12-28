import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')), ids = rows.map(r => r.qid)
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }
const O = ['option1', 'option2', 'option3', 'option4']
const pull = async () => { const { data, error } = await sb.from('questions').select('id,qid,is_published,review_status,correct_option,' + O.join(',')).in('qid', ids); if (error) throw error; return data }
const cur = await pull(); res.before = cur.map(c => [c.qid, c.is_published, c.review_status])
const { data: op, error: e1 } = await sb.from('online_papers').select('title,is_published,question_ids'); if (e1) res.papersError = e1.message
const uid = new Set(cur.map(c => c.id)); res.inPapers = (op || []).filter(p => (p.question_ids || []).some(i => uid.has(i))).map(p => [p.title, p.is_published])
for (const r of rows) {
  const c = cur.find(x => x.qid === r.qid)
  if (!c) { res.failed.push([r.qid, 'missing']); continue }
  if (c.is_published) { res.failed.push([r.qid, 'live, left alone']); continue }
  if (O.some((o, i) => c[o] !== r.options[i])) { res.failed.push([r.qid, 'options differ']); continue }
  if (c.correct_option !== r.old) { res.failed.push([r.qid, 'key already different']); continue }
  const { data, error } = await sb.from('questions').update({ correct_option: r.options[r.new - 1] }).eq('id', c.id).eq('is_published', false).select('qid')
  if (error || !data.length) res.failed.push([r.qid, error?.message || 'no row']); else res.inserted.push(r.qid)
}
const aft = await pull(); for (const r of rows) { const c = aft.find(x => x.qid === r.qid); if (!c || c.correct_option !== r.options[r.new - 1]) res.bad.push(r.qid) }
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res))
