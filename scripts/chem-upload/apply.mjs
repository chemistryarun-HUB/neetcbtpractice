import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ids = []
for (let i = 420; i <= 681; i++) ids.push('NCU13' + String(i).padStart(3, '0'))
for (let i = 328; i <= 504; i++) ids.push('NCU14' + String(i).padStart(3, '0'))
const res = { published: 0, failed: [] }
for (let i = 0; i < ids.length; i += 100) {
  const part = ids.slice(i, i + 100)
  const { data, error } = await sb.from('questions').update({ is_published: true }).in('qid', part).eq('is_published', false).select('qid')
  if (error) res.failed.push([i, error.message]); else res.published += data.length
}
const check = []
for (let i = 0; i < ids.length; i += 200) {
  const { data } = await sb.from('questions').select('qid,is_published').in('qid', ids.slice(i, i + 200))
  check.push(...data)
}
res.total = check.length; res.live = check.filter(r => r.is_published).length
fs.writeFileSync('scripts/chem-upload/dump/publish-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res))
