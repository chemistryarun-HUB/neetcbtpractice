import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const { error } = await sb.from('questions').update({ is_published: true }).eq('qid', 'NCU16511')
const { data } = await sb.from('questions').select('qid,is_published,correct_option').eq('qid', 'NCU16511')
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify({ error, data }))
