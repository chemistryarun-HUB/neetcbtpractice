import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', { rows, mv } = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }
const pull = async ids => { const o = []; for (let i = 0; i < ids.length; i += 100) { const { data, error } = await sb.from('questions').select('qid,source,unit,is_published,review_status').in('qid', ids.slice(i, i + 100)); if (error) throw error; o.push(...data) } return o }
const b = await pull(rows); if (b.length !== 180 || b.some(r => !r.source.startsWith('Aakash PST-26 04 ') || r.is_published)) throw new Error('foreign row')
for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').update({ review_status: 'approved' }).in('qid', rows.slice(i, i + 100)).eq('is_published', false).select('qid'); if (error) res.failed.push(error.message); else res.inserted.push(...data.map(d => d.qid)) }
// 4 questions of our own upload that sat in the wrong unit
if ((await pull(mv.map(m => m.new))).length) throw new Error('new id taken')
for (const m of mv) { const p = { qid: m.new, unit: m.unit, level: m.level, topic: m.topic }; if (m.chapter_name) p.chapter_name = m.chapter_name
  const { data, error } = await sb.from('questions').update(p).eq('qid', m.old).eq('source', m.source).eq('is_published', false).select('qid'); if (error || data.length !== 1) res.failed.push([m.old, error?.message || 'no row']) }
{ const p = 'npu09/NPU09587_question_image_' + Date.now() + '.png', u = await sb.storage.from('question-images').upload(p, fs.readFileSync(dir + 'img/P04_17q.png'), { contentType: 'image/png' })
  const { data, error } = u.error ? u : await sb.from('questions').update({ question_image: sb.storage.from('question-images').getPublicUrl(p).data.publicUrl }).eq('qid', 'NPU09587').eq('source', 'Aakash PST-26 04 Q.17').select('qid,question_image'); if (error || data.length !== 1) res.failed.push(['img', error?.message]); else res.img = data }
const t = (await pull(rows)).reduce((a, r) => { const k = r.is_published + '|' + r.review_status; a[k] = (a[k] || 0) + 1; return a }, {})
res.renamed = [t, await pull(mv.map(m => m.new)), (await pull(mv.map(m => m.old))).length]
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
