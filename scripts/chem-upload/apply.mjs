import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const D = 'scripts/chem-upload/'
fs.mkdirSync(D + 'dump', { recursive: true })
const ids = []; for (let i = 357; i <= 591; i++) if (i !== 511) ids.push('NCU16' + String(i).padStart(3, '0'))
const { data: rows } = await sb.from('questions').select('qid,is_published,content_locked').in('qid', ids)
fs.writeFileSync(D + 'dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], missing: ids.filter(q => !rows.find(r => r.qid === q)) }
for (const r of rows) {
  try {
    if (r.content_locked) await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid)
    const { error } = await sb.from('questions').update({ is_published: true }).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    res.updated.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
const { data: after } = await sb.from('questions').select('qid,is_published').in('qid', ids)
res.publishedNow = after.filter(x => x.is_published).length
const { data: h } = await sb.from('questions').select('qid,is_published').eq('qid', 'NCU16511')
res.held = h
fs.writeFileSync(D + 'dump/apply-result.json', JSON.stringify(res, null, 1))
