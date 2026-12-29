import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const ids = ['0974a7af-3cf1-4cc3-9137-496ff4c3e46e', '7fa4f6f2-7211-4527-bf07-0a5e537a20ea', '085a88a1-e518-4ee7-9be7-2b02f1132595', '1f1ca020-4b10-402f-99c5-aa260688cdc5']
const { data, error } = await sb.from('online_papers').update({ is_published: true, class_filter: 'Class 12', target_year: '2027', student_ids: null }).in('id', ids).select('title,is_published,class_filter,target_year,student_ids')
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify({ error: error?.message, data }))
