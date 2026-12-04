import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const U = JSON.parse(fs.readFileSync('scripts/chem-upload/upd.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ts = Date.now(), res = { updated: [], failed: [], bad: [] }
const ids = Object.keys(U)
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const by = Object.fromEntries(rows.map(r => [r.qid, r]))
for (const qid of ids) {
  const r = by[qid]; if (!r) { res.failed.push([qid, 'missing']); continue }
  try {
    const { _img = {}, ...u } = U[qid]
    for (const [f, file] of Object.entries(_img)) {
      const path = `ncu13/${qid}_${f}_${ts}.png`
      const up = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/' + file), { contentType: 'image/png' })
      if (up.error) throw new Error('upload ' + f + ' ' + up.error.message)
      u[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
    }
    const lock = r.content_locked
    if (lock) { const { error } = await sb.from('questions').update({ content_locked: false }).eq('qid', qid); if (error) throw error }
    const { error } = await sb.from('questions').update(u).eq('qid', qid)
    if (lock) await sb.from('questions').update({ content_locked: true }).eq('qid', qid)
    if (error) throw error
    const { data: [n] } = await sb.from('questions').select('*').eq('qid', qid)
    for (const [f, v] of Object.entries(u)) if ((n[f] ?? null) !== (v ?? null)) res.bad.push([qid, f])
    if (n.content_locked !== r.content_locked || n.is_published !== r.is_published) res.bad.push([qid, 'lock/pub'])
    res.updated.push(qid)
  } catch (e) { res.failed.push([qid, e.message || String(e)]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log(JSON.stringify(res))
