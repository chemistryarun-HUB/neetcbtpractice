import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const J = {
  NCU15418: [55, 'Identify the major product in the following reaction.'], NCU29031: [55, 'Identify the major product in the following reaction.'],
  NCU15419: [56, 'Consider the chemical reaction given below. Product "A" is'], NCU28034: [56, 'Consider the chemical reaction given below. Product "A" is'],
  NCU15421: [58, 'In the following sequence of reactions, the major products B and C respectively are'], NCU35018: [58, 'In the following sequence of reactions, the major products B and C respectively are'],
}
const ts = Date.now()
const { data: rows } = await sb.from('questions').select('*').in('qid', Object.keys(J))
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [] }
for (const r of rows) {
  const [n, stem] = J[r.qid]
  try {
    const u = { question: stem }
    for (const [f, s] of [['question_image', 'q'], ['option1_image', 'o1'], ['option2_image', 'o2'], ['option3_image', 'o3'], ['option4_image', 'o4']]) {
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
