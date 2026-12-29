import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }
const cnt = async p => { const { count, error } = await sb.from('questions').select('qid', { count: 'exact', head: true }).like('source', p); if (error) throw error; return count }
res.before = [await cnt('Aakash Pre-NEET-26 %'), await cnt('Aakash CST-26 14 %')]
if (res.before[1]) throw new Error('CST-26 14 already used')
for (let i = 0; i < rows.length; i += 15) await Promise.all(rows.slice(i, i + 15).map(async r => {
  const { data, error } = await sb.from('questions').update({ source: r.source.replace('Pre-NEET-26 ', 'CST-26 14 ') }).eq('qid', r.qid).eq('source', r.source).select('qid,source,is_published,review_status')
  if (error || data.length !== 1) res.failed.push([r.qid, error?.message || 'no row']); else res.inserted.push(data[0]) }))
res.renamed = [await cnt('Aakash Pre-NEET-26 %'), await cnt('Aakash CST-26 14 %')]
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
