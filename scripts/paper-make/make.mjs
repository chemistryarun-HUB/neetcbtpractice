import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { data, error } = await sb.from('online_papers').update({ title: 'Boron Family + Thermal Properties of Matter for TR-01' })
  .eq('id', 'a374a5dc-b489-40da-b9cb-ab9e0ccc2d42').select('title,is_published').single()
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify(error ? { err: error.message } : data))
