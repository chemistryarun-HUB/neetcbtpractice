import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const u = await sb.from('online_papers').update({ title: 'Work Power Energy + Thermodynamics (Practice 2)' }).eq('id', '8a9f5eb5-da89-423b-89ed-b90a2927f40d').select('title,is_published,class_filter,student_ids')
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify({ d: (u.data || []).map(p => ({ ...p, student_ids: p.student_ids?.length })), e: u.error?.message }))
