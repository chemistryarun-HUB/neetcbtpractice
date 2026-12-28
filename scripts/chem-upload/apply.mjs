import { createClient } from '@supabase/supabase-js'
import fs from 'fs'; import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', { ids, sha } = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8'))
fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [] }, NAME = 'Organic Chemistry: Some Basic Principles'
const ck = k => crypto.createHash('sha256').update(ids.map((_, i) => k[i + 1]).join('')).digest('hex') === sha
try {
  const { data, error } = await sb.from('questions').select('qid,option1,option2,option3,option4,correct_option').in('qid', ids); if (error) throw error
  const by = Object.fromEntries(data.map(r => [r.qid, r])), key = {}
  ids.forEach((q, i) => { const r = by[q], c = r.correct_option; key[i + 1] = /^option[1-4]$/.test(c) ? c.slice(-1) : String([1, 2, 3, 4].findIndex(n => r['option' + n] === c) + 1) })
  if (!ck(key)) throw new Error('key differs from the printed key')
  const old = await sb.from('practice_papers').select('id').eq('name', NAME); if (old.error) throw old.error
  if (old.data.length) throw new Error('name already used')
  const ins = await sb.from('practice_papers').insert([{ name: NAME, physics_count: 0, chemistry_count: 100, botany_count: 0, zoology_count: 0, answer_key: key, is_active: false,
    syllabus_physics: '', syllabus_botany: '', syllabus_zoology: '', syllabus_chemistry: 'Hybridisation, sigma and pi bonds, shapes of carbon compounds, structural representations, classification, functional groups, homologous series, IUPAC nomenclature, structural isomerism' }]); if (ins.error) throw ins.error
  const b = await sb.from('practice_papers').select('*').eq('name', NAME).single(); if (b.error) throw b.error
  const p = b.data; res.inserted.push(p.name)
  res.check = { keys: Object.keys(p.answer_key).length, keyMatches: ck(p.answer_key), active: p.is_active, counts: [p.physics_count, p.chemistry_count, p.botany_count, p.zoology_count] }
} catch (e) { res.failed.push(e.message || String(e)) }
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res))
