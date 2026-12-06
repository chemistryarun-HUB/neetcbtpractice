import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { insert, upd } = JSON.parse(fs.readFileSync('scripts/chem-upload/payload.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], updated: [], skipped: [], failed: [], bad: [] }
const up = async (qid, f, file) => {
  const path = `ncu08/${qid}_${f}_${ts}.png`
  const u = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/' + file), { contentType: 'image/png' })
  if (u.error) throw new Error('upload ' + f + ' ' + u.error.message)
  return sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
}
// 1) updates of existing Unit 8 rows (LaTeX + EG source), with backup
const ids = Object.keys(upd)
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
const by = Object.fromEntries(rows.map(r => [r.qid, r]))
for (const qid of ids) {
  const r = by[qid]; if (!r) { res.failed.push([qid, 'missing']); continue }
  try {
    const u = upd[qid], lock = r.content_locked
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
// 2) inserts (unpublished drafts)
const { data: ex } = await sb.from('questions').select('qid').in('qid', insert.map(r => r.qid))
const exists = new Set((ex || []).map(r => r.qid))
for (const r0 of insert) {
  if (exists.has(r0.qid)) { res.skipped.push([r0.qid, 'exists']); continue }
  try {
    const { _img = {}, ...r } = r0
    for (const [f, file] of Object.entries(_img)) r[f] = await up(r.qid, f, file)
    const { error } = await sb.from('questions').insert(r)
    if (error) throw error
    res.inserted.push(r.qid)
  } catch (e) { res.failed.push([r0.qid, e.message || String(e)]) }
}
const { data: after } = await sb.from('questions').select('*').like('qid', 'NCU08%')
fs.writeFileSync('scripts/chem-upload/dump/u08-after.json', JSON.stringify(after, null, 1))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.inserted.length, res.updated.length, res.skipped.length, res.failed.length, res.bad.length)
