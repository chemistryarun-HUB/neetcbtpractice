import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { data: all, error } = await sb.from('questions').select('*').like('source', 'JEE MTG Hydrocarbon%')
if (error) throw error
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(all, null, 1))
const master = {}, old = []
for (const r of all) ((r.qid >= 'NCU14001' && r.qid <= 'NCU14327') ? (master[r.source] = r) : old.push(r))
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
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.old, res.updated.length, res.same.length, res.nomatch.length, res.failed.length, res.bad.length)
