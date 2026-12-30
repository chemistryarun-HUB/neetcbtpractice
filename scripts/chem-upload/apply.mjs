import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
// Text fixes on hidden Gujarati rows (medium gu, unpublished). Keeps the answer: a text-stored key follows its option.
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [], differs: [], keys: [], images: 0, updated: [] }
const n = s => String(s ?? '').replace(/\s+/g, ' ').trim()
for (const g of rows) {
  const { data: a, error } = await sb.from('questions').select('*').eq('qid', g.qid).maybeSingle()
  if (error || !a) { res.failed.push([g.qid, error?.message || 'missing']); continue }
  if (a.medium !== 'gu' || a.is_published) { res.failed.push([g.qid, 'not a hidden gu row']); continue }
  const u = {}
  for (const [k, v] of Object.entries(g)) if (k !== 'qid') { u[k] = v; const m = k.match(/^option([1-4])$/); if (m && n(a.correct_option) === n(a[k])) u.correct_option = v }
  const { error: e1 } = await sb.from('questions').update(u).eq('qid', g.qid).eq('medium', 'gu').eq('is_published', false)
  if (e1) { res.failed.push([g.qid, e1.message]); continue }
  const { data: b } = await sb.from('questions').select('*').eq('qid', g.qid).maybeSingle()
  if (!b || Object.entries(u).some(([k, v]) => n(b[k]) !== n(v))) res.bad.push(g.qid); else res.updated.push(g.qid)
}
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
