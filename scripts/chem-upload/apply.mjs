import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/'; fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }, all = []
for (let i = 0; ; i += 1000) { const { data, error } = await sb.from('answer_key_changes').select('qid,question_id,old_correct_option,new_correct_option,changed_at,status').eq('status', 'pending').order('changed_at').range(i, i + 999); if (error) throw error; all.push(...data); if (data.length < 1000) break }
// how many submitted tests contain each question (counts only)
const ids = [...new Set(all.map(r => r.question_id))], n = {}
for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(async id => { const { count, error } = await sb.from('test_attempts').select('id', { count: 'exact', head: true }).contains('question_ids', [id]); n[id] = error ? error.message : count }))
const q = {}; for (let i = 0; i < ids.length; i += 100) { const { data } = await sb.from('questions').select('id,source,is_published,review_status').in('id', ids.slice(i, i + 100)); for (const r of data) q[r.id] = r }
res.renamed = all.length; res.list = all.map(r => ({ ...r, tests: n[r.question_id], source: q[r.question_id]?.source, live: q[r.question_id]?.is_published }))
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
