import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const papers = JSON.parse(fs.readFileSync('scripts/chem-upload/papers.json', 'utf8'))
const rows = []
for (let from = 0; ; from += 500) {
  const { data, error } = await sb.from('questions').select('id,qid,is_active,is_published,medium').like('qid', 'NCU14%').order('qid').range(from, from + 499)
  if (error) throw error
  rows.push(...data); if (data.length < 500) break
}
const by = new Map(rows.map(r => [r.qid, r]))
const { data: ex, error: e0 } = await sb.from('online_papers').select('id,title')
if (e0) throw e0
const have = new Set(ex.map(p => p.title))
const now = Date.now(), out = { existingBefore: ex.length, papers: [] }
for (const [i, p] of papers.entries()) {
  const usable = p.qids.filter(q => { const r = by.get(q); return r && r.is_active && r.is_published && r.medium === 'en' })
  const dropped = p.qids.filter(q => !usable.includes(q))
  if (have.has(p.title)) { out.papers.push({ title: p.title, skipped: 'exists' }); continue }
  const { data, error } = await sb.from('online_papers').insert({
    title: p.title, mode: 'same', duration_min: Math.max(5, usable.length), medium: 'en',
    class_filter: null, target_year: null,
    sources: [{ subject: 'Chemistry', unit_id: 14, level: null, count: usable.length }],
    question_ids: usable.map(q => by.get(q).id), is_published: false,
    created_at: new Date(now - i * 1000).toISOString(),
  }).select('id,title,question_ids,duration_min,is_published').single()
  out.papers.push(error ? { title: p.title, error: error.message } : { id: data.id, title: data.title, n: data.question_ids.length, min: data.duration_min, published: data.is_published, dropped })
}
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
fs.writeFileSync('scripts/chem-upload/dump/result.json', JSON.stringify(out, null, 1))
