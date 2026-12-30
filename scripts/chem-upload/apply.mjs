import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { data, error } = await sb.from('questions').select('qid,question,option1,option2,option3,option4,correct_option,is_published').in('qid', ['NCU02595','NCU02647','NCU02670','NCU09476','NCU09519','NCU09530'])
if (error) throw error
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify({ inserted: [], failed: [], bad: data }, null, 1))
