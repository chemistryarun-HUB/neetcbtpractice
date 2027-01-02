import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const q = JSON.parse(fs.readFileSync('scripts/paper-make/qids.json')).map(x => x + 'G'), got = []
for (let i = 0; i < q.length; i += 90) { const r = await sb.from('questions').select('qid').in('qid', q.slice(i, i + 90)); got.push(...(r.data || []).map(x => x.qid)) }
const c = {}
for (const p of ['NPU14', 'NCU05', 'NBU11', 'NBU19']) { const r = await sb.from('questions').select('qid', { count: 'exact', head: true }).eq('medium', 'gu').gte('qid', p).lt('qid', p.slice(0, 3) + (+p.slice(3) + 1).toString().padStart(2, '0')); c[p] = r.count }
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify({ twins: got.length, guPerUnit: c }))
