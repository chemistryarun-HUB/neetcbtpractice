import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', { ids } = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')); fs.mkdirSync(dir + 'dump', { recursive: true })
const ch = []; for (let i = 0; i < ids.length; i += 150) ch.push(ids.slice(i, i + 150))
const failed = [], done = []
for (let i = 0; i < ch.length; i += 5) await Promise.all(ch.slice(i, i + 5).map(async c => {
  const { data, error } = await sb.from('questions').update({ is_published: false, review_status: 'approved' }).in('id', c).select('id,is_published,review_status')
  if (error) failed.push(error.message); else done.push(...data.filter(r => !r.is_published && r.review_status === 'approved').map(r => r.id))
}))
const s = new Set(done)
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify({ inserted: done, failed, bad: ids.filter(i => !s.has(i)) }))
