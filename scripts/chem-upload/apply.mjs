import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ids = ['NCU15543', 'NCU28068'], ts = Date.now()
const arr = n => String.raw`$\xrightarrow[\text{S}_\text{N}\text{${n} reaction}]{aq.\ \text{NaOH}}$`
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [] }
for (const r of rows) {
  try {
    const path = `ncu${r.qid.slice(3,5)}/${r.qid}_col_a4_image_${ts}.png`
    const up = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/180_a4.png'), { contentType: 'image/png' })
    if (up.error) throw new Error(up.error.message)
    const u = { col_a4_image: sb.storage.from('question-images').getPublicUrl(path).data.publicUrl,
      col_a1: '(–)-1-Bromo-2-ethylpentane (single enantiomer) ' + arr(2),
      col_a2: '(–)-2-Bromopentane (single enantiomer) ' + arr(2),
      col_a3: '(–)-3-Bromo-3-methylhexane (single enantiomer) ' + arr(1) }
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const [f, v] of Object.entries(u)) if (x[f] !== v) res.bad.push([r.qid, f])
    res.updated.push([r.qid, x.is_published])
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
