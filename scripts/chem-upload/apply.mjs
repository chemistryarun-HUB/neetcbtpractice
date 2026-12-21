import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const rows = []
for (let from = 0; ; from += 500) {
  const { data, error } = await sb.from('questions').select('*').like('qid', 'NCU14%').order('qid').range(from, from + 499)
  if (error) throw error
  rows.push(...data); if (data.length < 500) break
}
fs.writeFileSync('scripts/chem-upload/dump/u14.json', JSON.stringify(rows))
console.log('RESULT', rows.length)
