import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const u = await sb.from('online_papers').update({ title: 'Carbon Family + Thermal Properties of Matter' }).eq('id', '05e6eca1-251c-4bfc-96e9-c81d488b03e1').select('title,is_published')
const b = await sb.from('online_papers').select('title,is_published').eq('id', 'a374a5dc-b489-40da-b9cb-ab9e0ccc2d42')
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify({ d: u.data, e: u.error?.message, boron: b.data }))
