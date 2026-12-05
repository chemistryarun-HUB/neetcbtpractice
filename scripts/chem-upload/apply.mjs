import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const IDS = JSON.parse(fs.readFileSync('scripts/chem-upload/ids.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { data: rows, error } = await sb.from('questions').select('qid,is_published,content_locked').in('qid', IDS)
if (error) throw error
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const ids = rows.filter(r => !r.is_published).map(r => r.qid)
const res = { total: rows.length, toPublish: ids.length, failed: [] }
for (let i = 0; i < ids.length; i += 100) {
  const { error } = await sb.from('questions').update({ is_published: true }).in('qid', ids.slice(i, i + 100))
  if (error) res.failed.push([i, error.message])
}
const { data: after } = await sb.from('questions').select('qid,is_published').in('qid', IDS)
res.published = after.filter(r => r.is_published).length
res.notPublished = after.filter(r => !r.is_published).map(r => r.qid)
fs.writeFileSync('scripts/chem-upload/dump/published-ids.json', JSON.stringify(ids))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
