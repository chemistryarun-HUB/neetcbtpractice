import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const J = {
  NCU15489: [126, 'The major product of the following reaction is', true], NCU29044: [126, 'The major product of the following reaction is', true],
  NCU15490: [127, null, false], NCU26066: [127, null, false],
}
const ts = Date.now()
const { data: rows } = await sb.from('questions').select('*').in('qid', Object.keys(J))
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [] }
for (const r of rows) {
  const [n, stem, hasQ] = J[r.qid]
  try {
    const u = {}
    if (stem) u.question = stem
    const parts = [['option1_image', 'o1'], ['option2_image', 'o2'], ['option3_image', 'o3'], ['option4_image', 'o4']]
    if (hasQ) parts.unshift(['question_image', 'q'])
    for (const [f, s] of parts) {
      const path = `ncu${r.qid.slice(3,5)}/${r.qid}_${f}_${ts}.png`
      const up = await sb.storage.from('question-images').upload(path, fs.readFileSync(`scripts/chem-upload/img/${n}_${s}.png`), { contentType: 'image/png' })
      if (up.error) throw new Error(up.error.message)
      u[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
    }
    if (r.content_locked) { const { error } = await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid); if (error) throw error }
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const [f, v] of Object.entries(u)) if (x[f] !== v) res.bad.push([r.qid, f])
    if (x.content_locked !== r.content_locked || x.is_published !== r.is_published || x.correct_option !== r.correct_option) res.bad.push([r.qid, 'lock/pub/key'])
    res.updated.push([r.qid, r.correct_option, r.is_published])
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res))
