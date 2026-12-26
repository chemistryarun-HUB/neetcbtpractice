import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], failed: [], bad: [] }
const pull = async cols => { const o = []; for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').select(cols).in('qid', rows.slice(i, i + 100).map(r => r.qid)); if (error) throw error; o.push(...data) } return o }
res.renamed = await pull('qid,is_published,question,option1,option2,option3,option4,correct_option,source,question_tag'); fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res))
