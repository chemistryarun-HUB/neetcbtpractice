import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')), held = new Set(rows.filter(r => r.held).map(r => r.qid))
fs.mkdirSync(dir + 'dump', { recursive: true })
const pull = async () => { const o = []; for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').select('qid,source,is_published,review_status,is_active').in('qid', rows.slice(i, i + 100).map(r => r.qid)); if (error) throw error; o.push(...data) } if (o.some(r => !/^Aakash (CST|PST|Pre-NEET)-26 /.test(r.source))) throw new Error('foreign row'); return o }
const tally = a => a.reduce((t, r) => { const k = [held.has(r.qid) ? 'held' : 'main', r.is_published ? 'live' : 'off', r.review_status, r.is_active].join('|'); t[k] = (t[k] || 0) + 1; return t }, {})
const res = { inserted: [], failed: [], bad: [] }
// 2. CST + FTS papers: approved but hidden
const b = await pull(); res.before = tally(b)
const todo = b.filter(r => !held.has(r.qid) && !r.is_published && r.review_status !== 'approved').map(r => r.qid)
for (let i = 0; i < todo.length; i += 100) {
  const { data, error } = await sb.from('questions').update({ review_status: 'approved' }).in('qid', todo.slice(i, i + 100)).eq('is_published', false).select('qid')
  if (error) res.failed.push([todo[i], error.message]); else res.inserted.push(...data.map(d => d.qid)) }
res.renamed = tally(await pull())
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
