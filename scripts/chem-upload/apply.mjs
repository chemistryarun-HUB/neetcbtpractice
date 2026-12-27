import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')); fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [], list: [] }
for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').select('id,qid,source,question,option1,option2,option3,option4,correct_option,is_published,explanation').in('qid', rows.slice(i, i + 100)); if (error) res.failed.push(error.message); else res.list.push(...data) }
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
