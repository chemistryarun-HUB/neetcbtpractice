import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const U = JSON.parse(fs.readFileSync('scripts/chem-upload/upd.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ts = Date.now(), res = { updated: [], failed: [], bad: [] }, backup = []
const { data: base } = await sb.from('questions').select('*').in('qid', Object.keys(U))
const by = Object.fromEntries(base.map(r => [r.qid, r]))
for (const qid of Object.keys(U)) {
  const r0 = by[qid]; if (!r0) { res.failed.push([qid, 'missing']); continue }
  let targets = [r0]
  if ((r0.source || '').startsWith('JEE MTG')) {
    const { data: same } = await sb.from('questions').select('*').eq('source', r0.source)
    targets = same.filter(s => s.question === r0.question && s.option1 === r0.option1)
  }
  const { _img = {}, ...u0 } = U[qid]
  for (const [f, file] of Object.entries(_img)) {
    const path = `ncu23/${qid}_${f}_${ts}.png`
    const up = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/' + file), { contentType: 'image/png' })
    if (up.error) { res.failed.push([qid, 'upload ' + up.error.message]); continue }
    u0[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
  }
  for (const r of targets) {
    try {
      backup.push(r)
      const lock = r.content_locked
      if (lock) { const { error } = await sb.from('questions').update({ content_locked: false }).eq('qid', r.qid); if (error) throw error }
      const { error } = await sb.from('questions').update(u0).eq('qid', r.qid)
      if (lock) await sb.from('questions').update({ content_locked: true }).eq('qid', r.qid)
      if (error) throw error
      const { data: [n] } = await sb.from('questions').select('*').eq('qid', r.qid)
      for (const [f, v] of Object.entries(u0)) if ((n[f] ?? null) !== (v ?? null)) res.bad.push([r.qid, f])
      if (n.content_locked !== r.content_locked || n.is_published !== r.is_published) res.bad.push([r.qid, 'lock/pub'])
      res.updated.push(r.qid)
    } catch (e) { res.failed.push([r.qid, e.message || String(e)]) }
  }
}
fs.writeFileSync('scripts/chem-upload/dump/upd-backup.json', JSON.stringify(backup, null, 1))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log(JSON.stringify(res))
