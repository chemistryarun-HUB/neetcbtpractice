import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import { sourceGroup, splitSource } from '../../src/lib/sources.js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/dump/'; fs.mkdirSync(dir, { recursive: true }); const o = []; let last = null, n = 0
for (;;) {
  let q = sb.from('questions').select('id,qid,subject,medium,unit,level,source,question_tag,is_published,review_status,is_active').order('id').limit(1000)
  if (last) q = q.gt('id', last)
  const { data, error } = await q; if (error) throw error
  if (!data.length) break
  n += data.length; last = data.at(-1).id
  for (const r of data) if (sourceGroup(r) === 'AHM') o.push([r.id, r.qid, r.subject, r.medium, r.unit, r.level, splitSource(r.source).book, r.question_tag, r.is_published ? 'live' : r.review_status === 'approved' ? 'hidden' : r.review_status || 'draft', r.is_active])
}
const p = await sb.from('online_papers').select('id,title,mode,is_published,question_ids,sources')
fs.writeFileSync(dir + 'uahm.json', JSON.stringify({ total: n, rows: o, papers: p.data, perr: p.error }))
fs.writeFileSync(dir + 'apply-result.json', JSON.stringify({ inserted: [], failed: [], bad: [], left: o.length }))
