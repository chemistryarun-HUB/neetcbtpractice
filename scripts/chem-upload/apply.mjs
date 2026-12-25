import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], failed: [], bad: [] }
const pull = async cols => { const o = []; for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').select(cols).in('qid', rows.slice(i, i + 100).map(r => r.qid)); if (error) throw error; o.push(...data) } return o }
const ex = await pull('qid')
const have = new Set(ex.map(r => r.qid))
const one = async r0 => {
  if (have.has(r0.qid)) { res.failed.push([r0.qid, 'exists']); return }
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
for (let i = 0; i < rows.length; i += 6) await Promise.all(rows.slice(i, i + 6).map(one))
const after = await pull('qid,level,is_published,correct_option,option1,option2,option3,option4,question_tag,source')
for (const r of rows) { const a = after.find(x => x.qid === r.qid); if (!a || a.level !== r.level || a.is_published || a.correct_option !== r.correct_option || a.source !== r.source) res.bad.push(r.qid) }
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))

// extra step: update question, options, answer and match columns of unpublished drafts that differ from rows.json
{ const K = ['question', 'option1', 'option2', 'option3', 'option4', 'correct_option', ...[1, 2, 3, 4, 5].flatMap(i => ['col_a' + i, 'col_b' + i])]
  const cur = await pull('qid,is_published,' + K.join(','))
  res.renamed = []
  for (const r of rows) { const c = cur.find(x => x.qid === r.qid); if (!c || c.is_published) { res.renamed.push([r.qid, 'skipped']); continue }
    const u = Object.fromEntries(K.filter(k => r[k] !== undefined && (r[k] ?? null) !== (c[k] ?? null)).map(k => [k, r[k]])); if (!Object.keys(u).length) continue
    const { data, error } = await sb.from('questions').update(u).eq('qid', r.qid).eq('is_published', false).select('qid')
    res.renamed.push([r.qid, error ? error.message : data.length]) }
  fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1)) }
