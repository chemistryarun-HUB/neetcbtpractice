import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
let rows = [], from = 0
while (true) {
  const { data, error } = await sb.from('questions').select('*').like('qid', 'NCU%').range(from, from + 999)
  if (error) throw error; rows.push(...data); if (data.length < 1000) break; from += 1000
}
fs.writeFileSync('scripts/chem-upload/dump/chem-all.json', JSON.stringify(rows))
console.log('RESULT', rows.length)
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify({ n: rows.length }))
