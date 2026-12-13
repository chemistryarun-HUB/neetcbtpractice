import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ids = []
ids.push(...'NCU04100 NCU04115 NCU04140 NCU04145 NCU04225 NCU04229 NCU04248 NCU04278 NCU04283 NCU04288 NCU04297 NCU04299 NCU04302 NCU04306 NCU04308 NCU04364 NCU04400 NCU04401 NCU04402 NCU04403 NCU04404 NCU04405 NCU04406 NCU04407 NCU04408 NCU04409 NCU04411 NCU04413 NCU04414 NCU04415'.split(' '))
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
