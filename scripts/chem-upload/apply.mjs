import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ids = ['NCU15543', 'NCU28068'], ts = Date.now()
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [], info: [] }
for (const r of rows) {
  res.info.push([r.qid, r.question_type, r.correct_option, r.col_a4, r.question_image, r.content_locked, r.is_published])
  try {
    if (r.content_locked) { res.failed.push([r.qid, 'locked']); continue }
    const path = `ncu${r.qid.slice(3,5)}/${r.qid}_col_a4_image_${ts}.png`
    const up = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/180_a4.png'), { contentType: 'image/png' })
    if (up.error) throw new Error(up.error.message)
    const u = { col_a4: '', col_a4_image: sb.storage.from('question-images').getPublicUrl(path).data.publicUrl, question_image: null,
      question: 'Match the reactions in List-I with the features of their products in List-II and choose the correct option.' }
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const [f, v] of Object.entries(u)) if (x[f] !== v) res.bad.push([r.qid, f])
    res.updated.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res))
