import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const D = 'scripts/chem-upload/'
fs.mkdirSync(D + 'dump', { recursive: true })
const U = JSON.parse(fs.readFileSync(D + 'upd.json', 'utf8')), ts = Date.now()
const ids = Object.keys(U)
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync(D + 'dump/upd-backup.json', JSON.stringify(rows, null, 1))
const res = { updated: [], failed: [], bad: [], missing: ids.filter(q => !rows.find(r => r.qid === q)) }
for (const r of rows) {
  try {
    const spec = { ...U[r.qid] }; const imgs = spec._img || {}; delete spec._img
    for (const [field, file] of Object.entries(imgs)) {
      const path = `ncu17/${r.qid}_${field}_${ts}.png`
      const up = await sb.storage.from('question-images').upload(path, fs.readFileSync(D + 'img/' + file), { contentType: 'image/png' })
      if (up.error) throw new Error(up.error.message)
      spec[field] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
    }
    if (r.content_locked) await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid)
    const { error } = await sb.from('questions').update(spec).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const k of Object.keys(spec)) if ((x[k] ?? null) !== (spec[k] ?? null)) res.bad.push([r.qid, k])
    if (x.content_locked !== r.content_locked || x.is_published !== r.is_published) res.bad.push([r.qid, 'lock/pub'])
    res.updated.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
fs.writeFileSync(D + 'dump/apply-result.json', JSON.stringify(res, null, 1))
