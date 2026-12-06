import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const out = {}
const q = async (name, f) => { const { data, error } = await f(sb.from('questions').select('*')); out[name] = error ? error.message : data }
await q('u05', b => b.gte('qid', 'NCU05410').lte('qid', 'NCU05470'))
await q('u04img', b => b.in('qid', ['NCU04435', 'NCU04436', 'NCU04471', 'NCU04500']))
await q('mtc', b => b.like('qid', 'NCU0%').neq('question_type', 'Single Choice MCQ').limit(30))
fs.writeFileSync('scripts/chem-upload/dump/samples.json', JSON.stringify(out))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]))))
