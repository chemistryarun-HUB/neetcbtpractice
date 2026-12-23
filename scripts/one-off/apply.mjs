// One-off: NCU14009 question image redrawn in one row, also on copies of the same question.
import fs from 'fs'
import { createClient } from '@supabase/supabase-js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const { data: rows, error } = await sb.from('questions').select('*').ilike('question', '%conformational isomers of n-butane%potential energy%')
if (error) throw error
const master = rows.find(r => r.qid === 'NCU14009')
if (!master) throw new Error('NCU14009 not found')
const opts = r => [1, 2, 3, 4].map(i => r[`option${i}`]).join('|')
const same = r => r.question_image === master.question_image || (r.source === master.source && opts(r) === opts(master))
for (const r of rows) console.log('ROW', r.qid, r.unit, r.source, 'live', r.is_published, 'locked', r.content_locked, r.correct_option, opts(r), same(r) ? 'UPDATE' : 'skip', r.question_image)
const path = 'ncu14/NCU14009_question_image_one-row.png'
const up = await sb.storage.from('question-images').upload(path, fs.readFileSync(new URL('NCU14009.png', import.meta.url)), { upsert: true, contentType: 'image/png' })
if (up.error) throw up.error
const url = sb.storage.from('question-images').getPublicUrl(path).data.publicUrl
const res = await fetch(url)
console.log('image', url, res.status, (await res.arrayBuffer()).byteLength)
if (!res.ok) throw new Error('image is not public')
for (const r of rows.filter(same)) {
  const { data, error: e } = await sb.from('questions').update({ question_image: url }).eq('id', r.id).select('*').single()
  if (e) throw e
  const changed = Object.keys(data).filter(k => JSON.stringify(data[k]) !== JSON.stringify(r[k]))
  console.log('DONE', data.qid, 'changed:', changed.join())
}
