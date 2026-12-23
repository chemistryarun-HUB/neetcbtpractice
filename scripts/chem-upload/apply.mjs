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

{ const U = {"NBU26320": {"option3": "Spongy tissue that is also the site of production of thrombocytes", "option4": "Alone constitutes about 50 per cent of the total lymphoid tissue"}, "NBU26329": {"option1": "Nicotine directly reduces muscle ATP production", "option2": "Carbon monoxide from smoking reduces concentration of haembound oxygen", "option3": "Carbon monoxide from smoking exhibits lesser affinity with Hb than that of oxygen", "option4": "Carbon monoxide binds with haemoglobin to form carbamino-hemoglobin irreversibly", "correct_option": "Carbon monoxide from smoking reduces concentration of haembound oxygen"}}; res.renamed = []
for (const [qid, d] of Object.entries(U)) { const { data, error } = await sb.from('questions').update(d).eq('qid', qid).like('source', 'Aakash N2_26%').eq('is_published', false).select('qid,option1,option2,option3,option4,correct_option'); res.renamed.push(error ? error.message : data) }
const { data: all } = await sb.from('questions').select('qid,is_published').like('qid', 'NBU%').like('source', 'Aakash N2_26%').limit(1000)
res.left = [all.length, all.filter(r => r.is_published).length]
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1)) }
