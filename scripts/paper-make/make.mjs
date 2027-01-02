import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const NEW = 'CBT-2 Practice Paper for RM'
const res = {}
const ex = await sb.from('practice_papers').select('id').eq('name', NEW)
if (ex.data?.length) res.err = 'name exists'
else { const u = await sb.from('practice_papers').update({ name: NEW }).eq('name', 'Thermal Properties, Solutions, Photosynthesis, Chemical Coordination').select('name,is_active'); res.u = u.data; res.e = u.error?.message }
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify(res))
