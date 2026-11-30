import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const J = { NCU15430: 67, NCU27031: 67, NCU15447: 84, NCU28041: 84, NCU15470: 107, NCU29037: 107, NCU15473: 110, NCU22196: 110, NCU15476: 113, NCU28050: 113 }
const ts = Date.now(), have = fs.readdirSync('scripts/chem-upload/img')
const { data: rows } = await sb.from('questions').select('*').in('qid', Object.keys(J))
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [] }
for (const r of rows) {
  const n = J[r.qid]
  try {
    const u = {}
    for (const [f, s] of [['question_image', 'q'], ['option1_image', 'o1'], ['option2_image', 'o2'], ['option3_image', 'o3'], ['option4_image', 'o4']]) {
      if (!have.includes(`${n}_${s}.png`)) continue
      const path = `ncu${r.qid.slice(3,5)}/${r.qid}_${f}_${ts}.png`
      const up = await sb.storage.from('question-images').upload(path, fs.readFileSync(`scripts/chem-upload/img/${n}_${s}.png`), { contentType: 'image/png' })
      if (up.error) throw new Error(up.error.message)
      u[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
      if (f.startsWith('option')) u[f.replace('_image', '')] = ''
    }
    // keep key slot; convert text key to optionN if needed
    if (!/^option[1-4]$/.test(r.correct_option)) {
      const k = [1, 2, 3, 4].find(i => r['option' + i] === r.correct_option)
      if (!k) throw new Error('key slot not found'); u.correct_option = 'option' + k
    }
    if (r.content_locked) { const { error } = await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid); if (error) throw error }
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const [f, v] of Object.entries(u)) if (x[f] !== v) res.bad.push([r.qid, f])
    if (x.content_locked !== r.content_locked || x.is_published !== r.is_published) res.bad.push([r.qid, 'lock/pub'])
    res.updated.push([r.qid, x.correct_option, r.is_published])
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify(res))
