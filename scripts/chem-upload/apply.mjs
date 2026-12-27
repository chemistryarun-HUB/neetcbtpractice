import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', qids = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')); fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [], before: [], pending: [] }
const { data: all, error } = await sb.from('answer_key_changes').select('*').eq('status', 'pending'); if (error) throw error
res.before = all
const todo = all.filter(c => qids.includes(c.qid))
res.gone = qids.filter(q => !todo.some(c => c.qid === q))
if (qids.length !== 55 || todo.length > 55) res.failed.push('mismatch, nothing changed')
else {
  const { data, error: e } = await sb.from('answer_key_changes').update({ status: 'dismissed', applied_at: new Date().toISOString(), note: 'Dismissed by admin. No re-grade' }).in('id', todo.map(c => c.id)).eq('status', 'pending').select('qid,status')
  if (e) res.failed.push(e.message); else res.inserted = data.map(d => d.qid)
}
const { data: h } = await sb.from('answer_key_changes').select('*').in('qid', [...res.gone, 'NCU01225', 'NCU23394']).order('changed_at'); res.handled = h
const { data: left } = await sb.from('answer_key_changes').select('qid').eq('status', 'pending'); res.pending = left.map(x => x.qid)
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
