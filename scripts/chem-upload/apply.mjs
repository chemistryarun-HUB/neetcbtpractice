import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { insert, payload, old, img, expect } = JSON.parse(fs.readFileSync('scripts/chem-upload/payload.json', 'utf8'))
const ts = Date.now()
async function upload(qid, field, file) {
  const path = `${qid.slice(0, 5).toLowerCase()}/${qid}_${field}_${ts}.png`
  const up = await sb.storage.from('question-images').upload(path, fs.readFileSync(`scripts/chem-upload/img/${file}`), { contentType: 'image/png', upsert: false })
  if (up.error) throw new Error(`upload ${qid} ${field}: ${up.error.message}`)
  return sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
}
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const res = { inserted: [], updated: [], skipped: [], failed: [], bad: [] }
const pre = {}; let preErr = null
for (const [pfx, want] of Object.entries(expect)) {
  const { data, error } = await sb.from('questions').select('qid').like('qid', pfx + '%')
  if (error) { preErr = error; break }
  const ids = (data || []).map(r => r.qid).filter(q => /^NCU\d{5}$/.test(q)).sort()
  pre[pfx] = ids[ids.length - 1]
}
const bad0 = Object.entries(expect).filter(([p, w]) => pre[p] !== w)
if (preErr || bad0.length) { fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify({ abort: true, preErr, pre, bad0 }, null, 1)); console.log('ABORT', preErr, pre); process.exit(0) }
// inserts
const { data: ex } = await sb.from('questions').select('qid').in('qid', insert.map(r => r.qid))
const exists = new Set((ex || []).map(r => r.qid))
for (const r0 of insert) {
  if (exists.has(r0.qid)) { res.skipped.push([r0.qid, 'exists']); continue }
  try {
    const r = { ...r0 }
    for (const [f, file] of Object.entries(img[r.qid] || {})) r[f] = await upload(r.qid, f, file)
    const { error } = await sb.from('questions').insert(r)
    if (error) { res.failed.push([r.qid, error.message]); continue }
    res.inserted.push(r.qid)
  } catch (e) { res.failed.push([r0.qid, e.message]) }
}
// updates
const ids = Object.keys(payload)
const { data: rows } = await sb.from('questions').select('*').in('qid', ids)
const by = Object.fromEntries(rows.map(r => [r.qid, r]))
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(rows, null, 1))
for (const qid of ids) {
  const r = by[qid]
  if (!r) { res.skipped.push([qid, 'missing']); continue }
  if (r.source_locked) { res.skipped.push([qid, 'source_locked']); continue }
  if (r.content_locked) {
    if (r.source_locked) { res.skipped.push([qid, 'locked+source_locked']); continue }
    for (const k of Object.keys(payload[qid])) if (!['source','question_tag'].includes(k)) delete payload[qid][k]
    for (const k of Object.keys(old[qid])) if (!['source','question_tag'].includes(k)) delete old[qid][k]
    res.skipped.push([qid, 'content-locked: source only'])
    if (!Object.keys(payload[qid]).length) continue
  }
  const drift = Object.keys(old[qid]).filter(f => (r[f] ?? null) !== (old[qid][f] ?? null))
  if (drift.length) { res.skipped.push([qid, 'drift:' + drift.join(',')]); continue }
  try {
    const u = { ...payload[qid] }
    for (const [f, file] of Object.entries(img[qid] || {})) u[f] = await upload(qid, f, file)
    const { error } = await sb.from('questions').update(u).eq('qid', qid)
    if (error) { res.failed.push([qid, error.message]); continue }
    res.updated.push(qid)
    const { data: [n] } = await sb.from('questions').select('*').eq('qid', qid)
    for (const [f, v] of Object.entries(u)) if (n[f] !== v) res.bad.push([qid, f])
    if (n.is_published !== r.is_published || n.content_locked !== r.content_locked) res.bad.push([qid, 'lock/publish'])
  } catch (e) { res.failed.push([qid, e.message]) }
}
// verify inserts
const { data: chk } = await sb.from('questions').select('*').in('qid', insert.map(r => r.qid))
for (const r0 of insert) { const n = chk.find(x => x.qid === r0.qid); if (!n) { res.bad.push([r0.qid, 'missing']); continue }
  for (const [f, v] of Object.entries(r0)) if ((n[f] ?? null) !== (v ?? null)) res.bad.push([r0.qid, f])
  for (const f of Object.keys(img[r0.qid] || {})) if (!n[f]) res.bad.push([r0.qid, f + ' empty']) }
res.insertCheck = chk
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', JSON.stringify({ ...res, insertCheck: chk.length }))
