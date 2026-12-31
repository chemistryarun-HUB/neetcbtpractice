import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const res = {}
try {
  const q = await sb.from('questions').select('qid,correct_option,is_published').eq('qid', 'NCU23532').single(); if (q.error) throw q.error
  res.before = q.data
  if (q.data.correct_option !== 'option3') throw new Error('unexpected key ' + q.data.correct_option)
  const u = await sb.from('questions').update({ correct_option: 'option1' }).eq('qid', 'NCU23532').select('qid,correct_option').single(); if (u.error) throw u.error
  res.q = u.data
  const p = await sb.from('practice_papers').select('id,answer_key,is_active').eq('name', 'Electron Displacement Effects').single(); if (p.error) throw p.error
  if (p.data.answer_key['26'] !== '3') throw new Error('paper key 26 = ' + p.data.answer_key['26'])
  const k = { ...p.data.answer_key, 26: '1' }
  const pu = await sb.from('practice_papers').update({ answer_key: k }).eq('id', p.data.id).select('answer_key,is_active').single(); if (pu.error) throw pu.error
  res.paper = { k26: pu.data.answer_key['26'], active: pu.data.is_active }
  const a = await sb.from('practice_paper_attempts').select('id', { count: 'exact', head: true }).eq('paper_id', p.data.id)
  res.attempts = a.error ? a.error.message : a.count
  const o = await sb.from('online_papers').select('title').contains('question_ids', [q.data.id || ''])
} catch (e) { res.err = e.message }
fs.mkdirSync('scripts/paper-make/dump', { recursive: true })
fs.writeFileSync('scripts/paper-make/dump/result.json', JSON.stringify(res))
