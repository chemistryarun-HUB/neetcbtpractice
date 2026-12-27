import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }, ids = rows.map(r => r.qid)
for (const r of rows) {
  const { data, error } = await sb.from('questions').update({ review_status: 'approved', ...(r.key ? { correct_option: r.key } : {}) }).eq('qid', r.qid).eq('source', r.source).eq('is_published', false).select('qid')
  if (error || data.length !== 1) res.failed.push([r.qid, error?.message || 'no row']); else res.inserted.push(r.qid) }
const { data } = await sb.from('questions').select('qid,correct_option,option4,is_published,review_status').in('qid', ids)
for (const r of rows) { const a = data.find(x => x.qid === r.qid); if (!a || a.is_published || a.review_status !== 'approved' || (r.key && (a.correct_option !== r.key || a.option4 !== r.key))) res.bad.push(r.qid) }
const { data: log } = await sb.from('answer_key_changes').select('qid,status,old_correct_option,new_correct_option').in('qid', rows.filter(r => r.key).map(r => r.qid)); res.renamed = log
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
