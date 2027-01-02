import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const ids = ['NCU02595','NCU02647','NCU02670','NCU09476','NCU09519','NCU09530'], C = 'qid,question,option1,option2,option3,option4,correct_option,is_published'
const get = async () => { const { data, error } = await sb.from('questions').select(C).in('qid', ids); if (error) throw error; return data }
const fx = s => s.replace(/\$[^$]*\$/g, m => m.replace(/\nu(?![a-z])/g, '\\nu'))
const before = await get(), res = { inserted: [], failed: [], bad: [], before }
for (const r of before) { const q = fx(r.question); if (q === r.question) { res.failed.push([r.qid, 'nothing to change']); continue }
  const { data, error } = await sb.from('questions').update({ question: q }).eq('qid', r.qid).eq('question', r.question).select('qid')
  error || data.length !== 1 ? res.failed.push([r.qid, error?.message || data.length]) : res.inserted.push(r.qid) }
res.after = await get()
for (const a of res.after) { const b = before.find(x => x.qid === a.qid); if (/\nu/.test(a.question) || ['option1','option2','option3','option4','correct_option','is_published'].some(k => a[k] !== b[k])) res.bad.push(a.qid) }
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
