import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }, ids = rows.map(r => r.qid)
const pull = async () => { const o = []; for (let i = 0; i < ids.length; i += 100) { const { data, error } = await sb.from('questions').select('qid,source,correct_option,option3,is_published,review_status,is_active').in('qid', ids.slice(i, i + 100)); if (error) throw error; o.push(...data) } return o }
const b = await pull(); res.before = b
if (b.length !== rows.length || b.some(a => !/^Aakash /.test(a.source || ''))) throw new Error('row check ' + b.length)
for (const r of rows.filter(r => r.key)) { const { data, error } = await sb.from('questions').update({ correct_option: r.key }).eq('qid', r.qid).eq('is_published', false).eq('option3', r.key).select('qid'); if (error || data.length !== 1) res.failed.push([r.qid, error?.message || 'key not set']) }
const todo = b.filter(a => !a.is_published && a.review_status !== 'approved').map(a => a.qid)
for (let i = 0; i < todo.length; i += 100) { const { data, error } = await sb.from('questions').update({ review_status: 'approved' }).in('qid', todo.slice(i, i + 100)).eq('is_published', false).select('qid'); if (error) res.failed.push([todo[i], error.message]); else res.inserted.push(...data.map(d => d.qid)) }
const a = await pull(), t = {}
for (const x of a) { const k = [x.is_published ? 'live' : 'off', x.review_status, x.is_active].join('|'); t[k] = (t[k] || 0) + 1; const r = rows.find(r => r.qid === x.qid); if (r.key && x.correct_option !== r.key) res.bad.push(x.qid) }
res.renamed = t
// any Aakash question still a draft?
const left = []; for (const s of ['Aakash N2_26 %', 'Aakash Momentum %', 'Aakash Module%', 'Aakash CST-26 %', 'Aakash FTS-26 %']) { const { data, error } = await sb.from('questions').select('qid').like('source', s).eq('is_published', false).is('review_status', null).limit(50); left.push([s, error ? error.message : data.map(d => d.qid)]) }
res.left = left
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
