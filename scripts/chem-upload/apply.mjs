import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { insert } = JSON.parse(fs.readFileSync('scripts/chem-upload/payload.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], skipped: [], failed: [] }
const up = async (qid, f, file) => {
  const path = `${qid.slice(0, 5).toLowerCase()}/${qid}_${f}_${ts}.png`
  const u = await sb.storage.from('question-images').upload(path, fs.readFileSync('scripts/chem-upload/img/' + file), { contentType: 'image/png' })
  if (u.error) throw new Error('upload ' + f + ' ' + u.error.message)
  return sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
}
const ids = insert.map(r => r.qid), exists = new Set()
for (let i = 0; i < ids.length; i += 200) {
  const { data, error } = await sb.from('questions').select('qid').in('qid', ids.slice(i, i + 200))
  if (error) throw error
  data.forEach(r => exists.add(r.qid))
}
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
const after = {}
for (const p of ['NCU13', 'NCU14']) {
  const { data } = await sb.from('questions').select('qid,is_published,question_image,option1_image').like('qid', p + '%').gte('qid', p === 'NCU13' ? 'NCU13420' : 'NCU14328').order('qid')
  after[p] = data
}
fs.writeFileSync('scripts/chem-upload/dump/after.json', JSON.stringify(after, null, 1))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res, null, 1))
console.log('RESULT', res.inserted.length, res.skipped.length, res.failed.length)
