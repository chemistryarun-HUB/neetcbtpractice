import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const out = {}
for (const p of ['NCU13', 'NCU14']) {
  let all = [], from = 0
  while (true) { const { data, error } = await sb.from('questions').select('qid,unit,level,topic,question,option1,option2,option3,option4,correct_option,question_tag,source,is_published,content_locked,question_type').like('qid', p + '%').order('qid').range(from, from + 999); if (error) throw error; all = all.concat(data); if (data.length < 1000) break; from += 1000 }
  out[p] = all
}
// any AIIMS/JIPMER/NCERT/Exemplar chem rows whose source mentions Unit-13/14 elsewhere
const { data: other } = await sb.from('questions').select('qid,unit,source,question_tag,question').like('qid', 'NCU%').or('source.ilike.%Unit-13%,source.ilike.%Unit-14%')
out.other = other
fs.writeFileSync('scripts/chem-upload/dump/u1314.json', JSON.stringify(out))
