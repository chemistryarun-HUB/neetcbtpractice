import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const U = JSON.parse(fs.readFileSync('scripts/chem-upload/upd.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const res = { updated: [], failed: [], bad: [] }
const { data: base } = await sb.from('questions').select('qid,level,content_locked,level_locked,is_published').in('qid', Object.keys(U))
for (const r of base) {
  try {
    const lk = {}; if (r.content_locked) lk.content_locked = false; if (r.level_locked) lk.level_locked = false
    if (Object.keys(lk).length) { const { error } = await sb.from('questions').update(lk).eq('qid', r.qid); if (error) throw error }
    const { error } = await sb.from('questions').update({ level: U[r.qid].level }).eq('qid', r.qid)
    const back = {}; if (r.content_locked) back.content_locked = true; if (r.level_locked) back.level_locked = true
    if (Object.keys(back).length) await sb.from('questions').update(back).eq('qid', r.qid)
    if (error) throw error
    const { data: [n] } = await sb.from('questions').select('qid,level,content_locked,level_locked,is_published').eq('qid', r.qid)
    if (n.level !== U[r.qid].level || n.content_locked !== r.content_locked || n.level_locked !== r.level_locked || n.is_published !== r.is_published) res.bad.push(r.qid)
    res.updated.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message || String(e)]) }
}
fs.writeFileSync('scripts/chem-upload/dump/backup.json', JSON.stringify(base, null, 1))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log(JSON.stringify(res))
