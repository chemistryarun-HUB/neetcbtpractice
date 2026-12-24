import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/dump/'; fs.mkdirSync(dir, { recursive: true }); const o = {}
for (let i = 0; ; i += 1000) {
  const { data, error } = await sb.from('questions').select('qid,correct_option').like('qid', 'NPU%').order('qid').range(i, i + 999)
  if (error) throw error
  for (const r of data) o[r.qid] = r.correct_option
  if (data.length < 1000) break
}
fs.writeFileSync(dir + 'upkeys.json', JSON.stringify(o)); fs.writeFileSync(dir + 'apply-result.json', JSON.stringify({ inserted: [], failed: [], bad: [], left: Object.keys(o).length }))
