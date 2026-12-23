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
for (const u of ['05', '08', '11', '12', '15', '16', '17', '18', '19', '20']) {
  const rows = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await sb.from('questions').select('qid,unit,chapter_name,topic,level,question,option1,option2,option3,option4,correct_option,source,question_type').like('qid', `NCU${u}%`).order('qid').range(from, from + 499)
    if (error) throw error
    rows.push(...data); if (data.length < 500) break
  }
  fs.writeFileSync(`${dir}dump/u${u}.json`, JSON.stringify(rows))
}
