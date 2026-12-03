import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { data } = await sb.from('questions').select('qid,source,source_locked,content_locked,is_published').in('qid', ['NCU27147','NCU23461','NCU28140','NCU27158','NCU27148'])
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(data))
