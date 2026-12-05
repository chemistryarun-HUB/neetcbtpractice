import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const out = {}
for (const u of [13, 14, 15, 16, 17, 18, 21]) {
  let all = [], from = 0
  while (true) {
    const { data, error } = await sb.from('questions').select('*').eq('subject', 'Chemistry').eq('unit', u).order('qid').range(from, from + 999)
    if (error) throw error
    all = all.concat(data); if (data.length < 1000) break; from += 1000
  }
  out[u] = all
}
fs.writeFileSync('scripts/chem-upload/dump/units.json', JSON.stringify(out))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]))))
console.log('RESULT')
