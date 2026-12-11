import { createClient } from '@supabase/supabase-js'
import { chaptersOf } from '../../src/lib/gseb.js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
for (const board of ['gseb', 'cbse']) for (const subject of ['physics', 'chemistry', 'biology']) {
  const { data: papers } = await sb.from('gseb_papers').select('id').eq('board', board).eq('subject', subject).eq('is_published', true)
  if (!papers?.length) continue
  const { data: sub, error } = await sb.from('gseb_subjective').select('marks, chapter_no').in('paper_id', papers.map(p => p.id)).range(0, 4999)
  if (error) { console.log(error.message); continue }
  const ids = new Set(chaptersOf(subject).map(c => c.id))
  const c = {}, k = {}
  for (const q of sub) { c[q.marks] = (c[q.marks] || 0) + 1; if (ids.has(q.chapter_no)) k[q.marks] = (k[q.marks] || 0) + 1 }
  console.log('COUNT', board, subject, papers.length, 'all', JSON.stringify(c), 'inChapters', JSON.stringify(k), 'types', [...new Set(sub.map(q => typeof q.marks))].join())
}
