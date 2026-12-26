import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], failed: [], bad: [], before: [] }
for (const r of rows) {
  try {
    const { data: [a] } = await sb.from('questions').select('*').eq('qid', r.qid)
    if (!a || a.source !== r.source) throw new Error('source mismatch')
    const up = {}, old = {}
    for (const [f, file] of Object.entries(r._img)) {
      const path = `${r.qid.slice(0, 5).toLowerCase()}/${r.qid}_${f}_${ts}.png`
      const u = await sb.storage.from('question-images').upload(path, fs.readFileSync(dir + 'img/' + file), { contentType: 'image/png' })
      if (u.error) throw u.error
      up[f] = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl; old[f] = a[f]
    }
    const { error } = await sb.from('questions').update(up).eq('qid', r.qid)
    if (error) throw error
    const { data: [b] } = await sb.from('questions').select('*').eq('qid', r.qid)
    if (Object.keys(up).some(f => b[f] !== up[f])) res.bad.push(r.qid)
    res.before.push([r.qid, old]); res.inserted.push(r.qid)
  } catch (e) { res.failed.push([r.qid, e.message || String(e)]) }
}
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
