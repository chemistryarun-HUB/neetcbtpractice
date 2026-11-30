import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { data: all, error } = await sb.from('questions').select('*').like('source', 'JEE MTG Halo%')
if (error) throw error
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(all, null, 1))
const master = {}, old = []
for (const r of all) (r.qid.startsWith('NCU15') ? (master[r.source] = r) : old.push(r))
const KEEP = new Set(['id', 'qid', 'created_at', 'unit', 'level', 'topic', 'chapter_name', 'is_published', 'is_active', 'medium', 'subject', 'uploaded_by',
  'content_locked', 'unit_locked', 'level_locked', 'difficulty_locked', 'tag_locked', 'source_locked', 'review_status', 'review_note', 'reviewed_at'])
const res = { old: old.length, master: Object.keys(master).length, updated: [], same: [], nomatch: [], failed: [], bad: [], inserted: [] }
const oldBySrc = {}
for (const r of old) {
  (oldBySrc[r.source] ||= []).push(r)
  const m = master[r.source]
  if (!m) { res.nomatch.push([r.qid, r.source]); continue }
  const u = {}
  for (const [k, v] of Object.entries(m)) if (!KEEP.has(k) && (r[k] ?? null) !== (v ?? null)) u[k] = v
  if (!Object.keys(u).length) { res.same.push(r.qid); continue }
  try {
    if (r.content_locked) { const { error } = await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid); if (error) throw error }
    const { error } = await sb.from('questions').update(u).eq('qid', r.qid)
    if (r.content_locked) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
    if (error) throw error
    const { data: [x] } = await sb.from('questions').select('*').eq('qid', r.qid)
    for (const [f, v] of Object.entries(u)) if ((x[f] ?? null) !== (v ?? null)) res.bad.push([r.qid, f])
    if (x.content_locked !== r.content_locked || x.is_published !== r.is_published) res.bad.push([r.qid, 'lock/pub'])
    res.updated.push([r.qid, Object.keys(u)])
  } catch (e) { res.failed.push([r.qid, e.message]) }
}
// copies of new parts into the old unit of their sibling
const parts = { 'JEE MTG Halo Q.200(i)': 'JEE MTG Halo Q.200(iv)', 'JEE MTG Halo Q.200(ii)': 'JEE MTG Halo Q.200(iv)', 'JEE MTG Halo Q.200(iii)': 'JEE MTG Halo Q.200(iv)', 'JEE MTG Halo Q.222(ii)': 'JEE MTG Halo Q.222(i)' }
for (const [src, sib] of Object.entries(parts)) {
  if (oldBySrc[src]) { res.inserted.push([src, 'exists', oldBySrc[src][0].qid]); continue }
  const s = (oldBySrc[sib] || [])[0], m = master[src]
  if (!s || !m) { res.failed.push([src, 'no sibling/master']); continue }
  const pfx = s.qid.slice(0, 5)
  const { data: ids } = await sb.from('questions').select('qid').like('qid', pfx + '%')
  const max = ids.map(x => x.qid).filter(q => /^NCU\d{5}$/.test(q)).sort().pop()
  const qid = pfx + String(+max.slice(5) + 1).padStart(3, '0')
  const row = {}
  for (const [k, v] of Object.entries(m)) if (!['id', 'created_at', 'reviewed_at'].includes(k)) row[k] = v
  Object.assign(row, { qid, unit: s.unit, level: s.level, topic: s.topic, chapter_name: s.chapter_name, is_published: s.is_published, content_locked: false })
  const { error } = await sb.from('questions').insert(row)
  if (error) res.failed.push([src, error.message]); else res.inserted.push([src, qid, s.unit, s.is_published])
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.old, res.updated.length, res.same.length, res.nomatch.length, res.failed.length, res.bad.length)
