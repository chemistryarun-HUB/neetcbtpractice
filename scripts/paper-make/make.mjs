import { createClient } from '@supabase/supabase-js'
import fs from 'fs'; import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/', { ids, sha } = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [] }, NAME = 'Thermal Properties, Solutions, Photosynthesis, Chemical Coordination'
const ck = k => crypto.createHash('sha256').update(ids.map((_, i) => k[i + 1]).join('')).digest('hex') === sha
try {
  const data = []
  for (let i = 0; i < ids.length; i += 90) { const r = await sb.from('questions').select('qid,option1,option2,option3,option4,correct_option').in('qid', ids.slice(i, i + 90)); if (r.error) throw r.error; data.push(...r.data) }
  const by = Object.fromEntries(data.map(r => [r.qid, r])), key = {}
  ids.forEach((q, i) => { const r = by[q], c = r.correct_option; key[i + 1] = /^option[1-4]$/.test(c) ? c.slice(-1) : String([1, 2, 3, 4].findIndex(n => r['option' + n] === c) + 1) })
  if (!ck(key)) throw new Error('key differs from the printed key')
  const old = await sb.from('practice_papers').select('id').eq('name', NAME); if (old.error) throw old.error
  if (old.data.length) throw new Error('name already used')
  const ins = await sb.from('practice_papers').insert([{ name: NAME, physics_count: 45, chemistry_count: 45, botany_count: 45, zoology_count: 45, answer_key: key, is_active: false,
    syllabus_physics: 'Thermal Properties of Matter', syllabus_chemistry: 'Solutions', syllabus_botany: 'Photosynthesis in Higher Plants', syllabus_zoology: 'Chemical Coordination and Integration' }]); if (ins.error) throw ins.error
  const b = await sb.from('practice_papers').select('*').eq('name', NAME).single(); if (b.error) throw b.error
  const p = b.data; res.inserted.push(p.name)
  res.check = { keys: Object.keys(p.answer_key).length, keyMatches: ck(p.answer_key), active: p.is_active, counts: [p.physics_count, p.chemistry_count, p.botany_count, p.zoology_count] }
} catch (e) { res.failed.push(e.message || String(e)) }
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(res))
