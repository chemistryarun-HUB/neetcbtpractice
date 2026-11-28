import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ids = ['NCU15367', 'NCU25046'], ts = Date.now()
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const files = { question_image: 'q.png', option1_image: 'o1.png', option2_image: 'o2.png', option3_image: 'o3.png', option4_image: 'o4.png' }
const res = { updated: [], failed: [], bad: [] }
for (const r of rows) {
  try {
    const u = {}
    for (const [f, file] of Object.entries(files)) {
      const path = `ncu${r.qid.slice(3,5)}/${r.qid}_${f}_${ts}.png`
      const up = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/' + file), { contentType: 'image/png' })
      if (up.error) throw new Error(up.error.message)
      u[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
    }
    u.question = 'Identify product A and product B.'
    if (r.content_locked) { const { error } = await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid); if (error) throw error }
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    const { data: [n] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const [f, v] of Object.entries(u)) if (n[f] !== v) res.bad.push([r.qid, f])
    if (n.content_locked !== r.content_locked || n.is_published !== r.is_published || n.correct_option !== r.correct_option) res.bad.push([r.qid, 'lock/pub/key'])
    res.updated.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res))
