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

{ const ids = 'NBU03213 NBU07032 NBU09078 NBU15032 NBU18020 NCU02317 NCU03023 NCU03498 NCU03501 NCU07127 NCU12058 NCU13369 NCU13482 NCU17534 NCU17676 NCU22150 NCU32075 NPU07115 NPU09212 NPU12153 NPU16101 NPU21247 NPU29148 NPU30212'.split(' ')
  const F = 'qid,is_published,shuffle_options,correct_option,option1,option2,option3,option4'
  const a = await sb.from('questions').select(F).in('qid', ids).order('qid'); if (a.error) throw a.error
  const u = await sb.from('questions').update({ shuffle_options: false }).in('qid', ids).select('qid')
  const b = await sb.from('questions').select(F).in('qid', ids).order('qid')
  res.live = { n: ids.length, found: a.data.length, err: u.error?.message || null, updated: u.data?.length, off: b.data.filter(q => q.shuffle_options === false).length, pub: b.data.filter(q => q.is_published).length,
    otherChanged: b.data.filter((q, i) => JSON.stringify({ ...q, shuffle_options: 0 }) !== JSON.stringify({ ...a.data[i], shuffle_options: 0 })).map(q => q.qid), before: a.data }
  fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1)) }
