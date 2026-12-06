import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const sel = 'qid,subject,unit,level,question_tag,source,content_locked,source_locked,tag_locked,is_published'
const a = await sb.from('questions').select(sel).like('source', '%,%').limit(5000)
const b = await sb.from('questions').select(sel).like('question_tag', '%,%').limit(5000)
fs.writeFileSync('scripts/chem-upload/dump/comma.json', JSON.stringify({ src: a.data || a.error, tag: b.data || b.error }, null, 1))
