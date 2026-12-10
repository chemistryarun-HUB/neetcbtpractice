// One-off: import the CBSE board-paper bundles (same logic as the app's Import Papers
// dialog), then publish every imported paper whose MCQs all have a key.
import fs from 'fs'
import { createClient } from '@supabase/supabase-js'
import { resolveCorrectOptionValue } from '../../src/lib/questionOptions.js'

const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const IMG = ['question_image', 'option1_image', 'option2_image', 'option3_image', 'option4_image']
const same = (a, b) => a.year === b.year && a.session === b.session && (a.medium || 'en') === (b.medium || 'en') && (a.set_no || '') === (b.set_no || '')
let failed = 0

for (const file of ['CBSE_Chemistry_board_papers.json', 'CBSE_Physics_board_papers.json']) {
  const B = JSON.parse(fs.readFileSync(new URL(file, import.meta.url)))
  const { data: existing, error } = await sb.from('gseb_papers').select('year, session, medium, set_no').eq('board', B.board).eq('subject', B.subject)
  if (error) { console.log('LIST ERROR', error.message); process.exit(1) }
  const urls = {}
  const url = async name => {
    if (!name) return null
    if (urls[name]) return urls[name]
    const path = `board-papers/${B.board}/${B.subject}/${name}`
    const buf = Buffer.from(B.images[name].split(',')[1], 'base64')
    const { error } = await sb.storage.from('question-images').upload(path, buf, { upsert: true, contentType: 'image/png' })
    if (error) throw new Error(`image ${name}: ${error.message}`)
    return (urls[name] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl)
  }
  const withImg = async q => { const o = { ...q }; for (const f of IMG) if (f in o) o[f] = await url(o[f]); return o }
  for (const p of B.papers) {
    const name = `${B.subject} ${p.year} ${p.session} ${p.set_no}`
    if (existing.some(x => same(x, p))) { console.log('SKIP (exists)', name); continue }
    const keyed = p.mcq.every(q => q.answer)
    const { data: paper, error } = await sb.from('gseb_papers').insert({
      board: B.board, subject: B.subject, year: p.year, session: p.session, medium: p.medium, set_no: p.set_no,
      paper_code: p.paper_code, duration_min: p.duration_min, mcq_count: p.mcq_count, key_status: p.key_status,
      part_b_rules: p.part_b_rules, is_published: false,
    }).select('id').single()
    if (error) { console.log('PAPER FAIL', name, error.message); failed++; continue }
    try {
      const mcq = []
      for (const q of p.mcq) {
        const { answer, ...r } = await withImg(q)
        const opts = [r.option1, r.option2, r.option3, r.option4].map(x => x || '')
        mcq.push({ ...r, paper_id: paper.id, correct_option: answer ? resolveCorrectOptionValue(`option${answer}`, opts) : '' })
      }
      const written = []
      for (const q of p.written) written.push({ ...(await withImg(q)), paper_id: paper.id })
      if (mcq.length) { const { error } = await sb.from('gseb_questions').insert(mcq); if (error) throw new Error('MCQ ' + error.message) }
      if (written.length) { const { error } = await sb.from('gseb_subjective').insert(written); if (error) throw new Error('written ' + error.message) }
      if (keyed) { const { error } = await sb.from('gseb_papers').update({ is_published: true }).eq('id', paper.id); if (error) throw new Error('publish ' + error.message) }
      console.log(keyed ? 'OK + PUBLISHED' : 'OK (draft, key missing)', name, mcq.length, 'MCQ', written.length, 'written')
    } catch (e) {
      await sb.from('gseb_papers').delete().eq('id', paper.id)
      console.log('FAIL', name, e.message); failed++
    }
  }
}
console.log('failed', failed)
if (failed) process.exit(1)
