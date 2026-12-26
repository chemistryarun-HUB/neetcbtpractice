import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const ts = Date.now(), res = { inserted: [], failed: [], bad: [] }
const pull = async cols => { const o = []; for (let i = 0; i < rows.length; i += 100) { const { data, error } = await sb.from('questions').select(cols).in('qid', rows.slice(i, i + 100).map(r => r.qid)); if (error) throw error; o.push(...data) } return o }

// extra step: update question, options, answer and match columns of unpublished drafts that differ from rows.json
{ const K = ['question', 'option1', 'option2', 'option3', 'option4', 'correct_option', ...[1, 2, 3, 4, 5].flatMap(i => ['col_a' + i, 'col_b' + i])]
  const cur = await pull('qid,is_published,' + K.join(','))
  res.renamed = []
  for (const r of rows) { const c = cur.find(x => x.qid === r.qid); if (!c || c.is_published) { res.renamed.push([r.qid, 'skipped']); continue }
    const u = Object.fromEntries(K.filter(k => r[k] !== undefined && (r[k] ?? null) !== (c[k] ?? null)).map(k => [k, r[k]])); if (!Object.keys(u).length) continue
    const { data, error } = await sb.from('questions').update(u).eq('qid', r.qid).eq('is_published', false).select('qid')
    res.renamed.push([r.qid, error ? error.message : data.length]) }
  fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1)) }
