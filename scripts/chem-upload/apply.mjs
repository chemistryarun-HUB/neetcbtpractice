import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], failed: [], bad: [] }
const { data: ex, error: e0 } = await sb.from('questions').select('qid').in('qid', rows.map(r => r.qid))
if (e0) throw e0
const have = new Set(ex.map(r => r.qid))
for (const r0 of rows) {
  if (have.has(r0.qid)) { res.failed.push([r0.qid, 'exists']); continue }
  try {
    const { _img = {}, _key, ...r } = r0
    for (const [f, file] of Object.entries(_img)) {
      const path = `${r.qid.slice(0, 5).toLowerCase()}/${r.qid}_${f}_${ts}.png`
      const u = await sb.storage.from('question-images').upload(path, fs.readFileSync(dir + 'img/' + file), { contentType: 'image/png' })
      if (u.error) throw u.error
      r[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
    }
    const { error } = await sb.from('questions').insert(r)
    if (error) throw error
    res.inserted.push(r.qid)
  } catch (e) { res.failed.push([r0.qid, e.message || String(e)]) }
}
const { data: after } = await sb.from('questions').select('qid,level,is_published,correct_option,option1,option2,option3,option4,question_tag,source').in('qid', rows.map(r => r.qid)).order('qid')
for (const r of rows) { const a = after.find(x => x.qid === r.qid); if (!a || a.level !== r.level || a.is_published || a.correct_option !== r.correct_option || a.source !== r.source) res.bad.push(r.qid) }
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))

// replaces image files of existing DRAFT rows; map.json = [[qid, field, file]]
for (const [qid, f, file] of JSON.parse(fs.readFileSync(dir + 'img/map.json', 'utf8'))) {
  try {
    const { data: r } = await sb.from('questions').select('qid,is_published,source').eq('qid', qid).single()
    if (!r || r.is_published || !r.source.startsWith('Aakash N2_26')) throw new Error('not an N2 draft')
    const path = `${qid.slice(0, 5).toLowerCase()}/${qid}_${f}_${ts}.png`
    const u = await sb.storage.from('question-images').upload(path, fs.readFileSync(dir + 'img/' + file), { contentType: 'image/png' })
    if (u.error) throw u.error
    const { data: d, error } = await sb.from('questions').update({ [f]: sb.storage.from('question-images').getPublicUrl(path).data.publicUrl }).eq('qid', qid).select('qid')
    if (error || d.length !== 1) throw error || new Error('no row')
    res.inserted.push(qid + ':' + f)
  } catch (e) { res.failed.push([qid, f, e.message || String(e)]) }
}
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
