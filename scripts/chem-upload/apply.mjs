import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const D = 'scripts/chem-upload/'
fs.mkdirSync(D + 'dump/cur', { recursive: true })
const ids = []; for (let i = 347; i <= 822; i++) ids.push('NCU17' + String(i).padStart(3, '0'))
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
let n = 0
for (const r of rows) for (const [k, v] of Object.entries(r)) {
  if (!k.endsWith('_image') || !v) continue
  try { const b = Buffer.from(await (await fetch(v)).arrayBuffer()); fs.writeFileSync(`${D}dump/cur/${Number(r.qid.slice(5)) - 346}_${k.replace('_image', '')}.${v.split('.').pop().split('?')[0]}`, b); n++ } catch (e) {}
}
fs.writeFileSync(D + 'dump/apply-result.json', JSON.stringify({ rows: rows.length, imgs: n }))
