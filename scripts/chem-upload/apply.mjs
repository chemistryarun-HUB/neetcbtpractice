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

{ const RE = /\([1-4]\)\s*(?:and|&|,|or)\s*\(?[1-4]\)/, all = []
  for (let i = 0; ; i += 1000) { const { data, error } = await sb.from('questions').select('qid,source,is_published,shuffle_options,option1,option2,option3,option4').order('qid').range(i, i + 999); if (error) throw error; all.push(...data); if (data.length < 1000) break }
  const hit = all.filter(q => q.shuffle_options !== false && [1, 2, 3, 4].some(k => RE.test(String(q['option' + k] || ''))))
  const mine = hit.filter(q => !q.is_published && /^Aakash (N2_26|Momentum)/.test(q.source || ''))
  res.fixed = []; res.other = hit.filter(q => !mine.includes(q)).map(q => [q.qid, q.is_published]); res.total = all.length
  for (let i = 0; i < mine.length; i += 50) { const { data, error } = await sb.from('questions').update({ shuffle_options: false }).in('qid', mine.slice(i, i + 50).map(q => q.qid)).eq('is_published', false).select('qid'); res.fixed.push(...(error ? [error.message] : data.map(x => x.qid))) }
  res.mine = mine.length
  fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1)) }
