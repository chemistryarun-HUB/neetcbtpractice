// One-off: replace CBSE Chemistry question/option images with redrawn ones (fix.json).
import fs from 'fs'
import { createClient } from '@supabase/supabase-js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const FIX = JSON.parse(fs.readFileSync(new URL('fix.json', import.meta.url)))
const { data: papers, error } = await sb.from('gseb_papers').select('id, year, session, set_no').eq('board', 'cbse').eq('subject', 'chemistry')
if (error) { console.log(error.message); process.exit(1) }
const backup = []
let failed = 0, done = 0
for (const [key, fields] of Object.entries(FIX)) {
  const [year, s, part, q] = key.split('|')
  const p = papers.find(x => x.year === +year && (s.includes('/') ? x.set_no === s : x.session === s && !x.set_no))
  if (!p) { console.log('NO PAPER', key); failed++; continue }
  const table = part === 'm' ? 'gseb_questions' : 'gseb_subjective'
  const { data: rows, error: e1 } = await sb.from(table).select('*').eq('paper_id', p.id).eq('q_no', +q)
  if (e1 || rows.length !== 1) { console.log('ROW?', key, e1?.message, rows?.length); failed++; continue }
  const row = rows[0]
  const upd = {}
  for (const [f, name] of Object.entries(fields)) {
    if (!name) { upd[f] = null; continue }
    const path = `board-papers/cbse/chemistry/r2/${name}`
    const { error: e2 } = await sb.storage.from('question-images').upload(path, fs.readFileSync(new URL('img/' + name, import.meta.url)), { upsert: true, contentType: 'image/png' })
    if (e2) { console.log('UPLOAD', name, e2.message); failed++; continue }
    upd[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
  }
  backup.push({ table, id: row.id, old: Object.fromEntries(Object.keys(upd).map(f => [f, row[f] ?? null])) })
  const { error: e3 } = await sb.from(table).update(upd).eq('id', row.id)
  if (e3) { console.log('UPDATE', key, e3.message); failed++; continue }
  done++
}
console.log('BACKUP', JSON.stringify(backup))
console.log('updated', done, 'failed', failed)
if (failed) process.exit(1)
