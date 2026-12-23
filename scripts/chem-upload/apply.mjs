import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
for (const u of ['01', '02', '03', '04', '06', '07', '09', '10', '13', '14', '21', '22', '23', '24']) {
  const rows = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await sb.from('questions').select('qid,chapter_name,unit,topic,level,question,option1,option2,option3,option4,correct_option,source,question_tag,question_type,difficulty_level,question_image,is_active,is_published,medium').like('qid', `NCU${u}%`).order('qid').range(from, from + 499)
    if (error) throw error
    rows.push(...data); if (data.length < 500) break
  }
  fs.writeFileSync(`scripts/chem-upload/dump/u${u}.json`, JSON.stringify(rows))
}
