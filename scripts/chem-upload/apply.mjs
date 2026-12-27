import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')), held = new Set(rows.filter(r => r.held).map(r => r.qid))
fs.mkdirSync(dir + 'dump', { recursive: true })
const pull = async () => { const o = []; for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').select('qid,source,is_published,review_status,is_active').in('qid', rows.slice(i, i + 100).map(r => r.qid)); if (error) throw error; o.push(...data) } if (o.some(r => !/^Aakash (CST|FTS)-26 /.test(r.source))) throw new Error('foreign row'); return o }
const tally = a => a.reduce((t, r) => { const k = [held.has(r.qid) ? 'held' : 'main', r.is_published ? 'live' : 'off', r.review_status, r.is_active].join('|'); t[k] = (t[k] || 0) + 1; return t }, {})
const res = { inserted: [], failed: [], bad: [] }
// 1. key of NCU01225 (and its Gujarati copy, if any)
const C = 'qid,is_published,option1,option2,option3,option4,correct_option'
const kq = async () => { const { data, error } = await sb.from('questions').select(C).in('qid', ['NCU01225', 'NCU01225G']); if (error) throw error; return data }
const k0 = await kq(); res.keyBefore = k0
for (const q of k0) if (q.option1.includes('250') && q.correct_option !== q.option1 && q.correct_option !== 'option1') {
  const { data, error } = await sb.from('questions').update({ correct_option: q.option1 }).eq('qid', q.qid).select('qid'); if (error || !data.length) res.failed.push([q.qid, error?.message || 'no row']) }
res.keyAfter = await kq()
{ const { data, error } = await sb.from('answer_key_changes').select('*').in('qid', ['NCU01225', 'NCU01225G']); res.keyLog = error ? error.message : data }
// 2. CST + FTS papers: approved but hidden
const b = await pull(); res.before = tally(b)
const todo = b.filter(r => !held.has(r.qid) && !r.is_published && r.review_status !== 'approved').map(r => r.qid)
for (let i = 0; i < todo.length; i += 100) {
  const { data, error } = await sb.from('questions').update({ review_status: 'approved' }).in('qid', todo.slice(i, i + 100)).eq('is_published', false).select('qid')
  if (error) res.failed.push([todo[i], error.message]); else res.inserted.push(...data.map(d => d.qid)) }
res.renamed = tally(await pull())
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
