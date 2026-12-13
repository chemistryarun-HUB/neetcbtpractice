import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const out = {}
for (const p of ['NCU06', 'NCU07', 'NCU08', 'NCU10', 'NCU05']) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('questions').select('qid,source,question_tag,question,option1,option2,option3,option4,correct_option,is_published,is_active,level,topic,unit').like('qid', p + '%').order('qid').range(from, from + 999)
    if (error) throw error
    rows.push(...data); if (data.length < 1000) break
  }
  out[p] = rows
}
fs.writeFileSync('scripts/chem-upload/dump/others.json', JSON.stringify(out))
console.log('RESULT')
