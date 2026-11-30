import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ids = ['NCU15469', 'NCU27035'], ts = Date.now()
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [] }
for (const r of rows) {
  try {
    const path = `ncu${r.qid.slice(3,5)}/${r.qid}_question_image_${ts}.png`
    const up = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/106_q.png'), { contentType: 'image/png' })
    if (up.error) throw new Error(up.error.message)
    const u = { question_image: sb.storage.from('question-images').getPublicUrl(path).data.publicUrl }
    if (r.content_locked) await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid)
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    if (x.question_image !== u.question_image || x.content_locked !== r.content_locked || x.is_published !== r.is_published) res.bad.push(r.qid)
    res.updated.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
