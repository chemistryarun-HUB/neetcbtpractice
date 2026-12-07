import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump/img', { recursive: true })
const { data, error } = await sb.from('questions').select('*').like('qid', 'NCU23%').order('qid')
if (error) throw error
fs.writeFileSync('scripts/chem-upload/dump/u23.json', JSON.stringify(data, null, 1))
let n = 0
for (const r of data.filter(r => r.level === 1)) for (const [k, v] of Object.entries(r)) {
  if (k.endsWith('image') && v && /^https/.test(v)) {
    try { const b = Buffer.from(await (await fetch(v)).arrayBuffer()); fs.writeFileSync(`scripts/chem-upload/dump/img/${r.qid}_${k}.png`, b); n++ } catch (e) { console.log('img fail', r.qid, k) }
  }
}
console.log('rows', data.length, 'imgs', n)
