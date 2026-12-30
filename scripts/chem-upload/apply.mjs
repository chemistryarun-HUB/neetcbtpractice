import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
// Gujarati copies: takes level/tag/images/answer slot from the live English row; hidden like the English ones
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [], differs: [], keys: [], images: 0 }
const pull = async ids => { const o = []; for (let i = 0; i < ids.length; i += 100) { const { data, error } = await sb.from('questions').select('*').in('qid', ids.slice(i, i + 100)); if (error) throw error; o.push(...data) } return new Map(o.map(r => [r.qid, r])) }
const en = await pull(rows.map(r => r._en)), have = await pull(rows.map(r => r.qid))
const TXT = ['question', 'option1', 'option2', 'option3', 'option4', ...[1, 2, 3, 4, 5, 6].flatMap(n => ['col_a' + n, 'col_b' + n])]
const COPY = ['subject', 'unit', 'level', 'topic', 'chapter_name', 'difficulty_level', 'question_tag', 'source', 'question_type', 'mtc_label_a', 'mtc_label_b', 'shuffle_options', 'question_image', 'option1_image', 'option2_image', 'option3_image', 'option4_image']
const n = s => String(s ?? '').replace(/\s+/g, ' ').trim()
const slot = r => { const c = n(r.correct_option), m = c.match(/^option([1-4])$/i); if (m) return +m[1]; const h = [1, 2, 3, 4].filter(i => n(r['option' + i]) === c); return h.length === 1 ? h[0] : 0 }
const good = []
for (const g of rows) {
  const e = en.get(g._en)
  if (have.has(g.qid)) { res.failed.push([g.qid, 'exists']); continue }
  if (!e) { res.failed.push([g.qid, 'no English row']); continue }
  const d = TXT.filter(k => n(e[k]) !== n(g._src[k]))
  if (d.length || !e.is_active) { res.differs.push([g._en, e.is_active, Object.fromEntries(d.map(k => [k, e[k]]))]); continue }
  const k = slot(e); if (!k) { res.failed.push([g.qid, 'key slot?', e.correct_option]); continue }
  if (k !== g._key) res.keys.push([g._en, g._key, k])
  const r = Object.fromEntries(COPY.map(c => [c, e[c]]))
  for (const t of TXT) if (g[t] !== undefined) r[t] = g[t]
  const o = [1, 2, 3, 4].map(i => n(g['option' + i]))
  Object.assign(r, { qid: g.qid, medium: 'gu', is_active: true, is_published: false, review_status: 'approved',
    correct_option: o[k - 1] && o.filter(x => x === o[k - 1]).length === 1 && !/^option/i.test(n(e.correct_option)) ? g['option' + k] : 'option' + k })
  if (COPY.some(c => c.endsWith('_image') && e[c])) res.images++
  good.push(r)
}
for (let i = 0; i < good.length; i += 25) {
  const p = good.slice(i, i + 25), { error } = await sb.from('questions').insert(p)
  if (!error) { res.inserted.push(...p.map(r => r.qid)); continue }
  for (const r of p) { const { error: e1 } = await sb.from('questions').insert(r); e1 ? res.failed.push([r.qid, e1.message]) : res.inserted.push(r.qid) }
}
const af = await pull(good.map(r => r.qid))
for (const r of good) { const a = af.get(r.qid); if (!a || a.is_published || a.medium !== 'gu' || slot(a) !== slot(en.get(r.qid.slice(0, -1))) || [...TXT, ...COPY].some(k => n(a[k]) !== n(r[k]))) res.bad.push(r.qid) }
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
