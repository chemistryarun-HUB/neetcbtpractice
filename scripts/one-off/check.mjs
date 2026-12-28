// Read-only: does the live site carry the audience filter, and what does it give a Class 12 student?
import { paperIsFor } from '../../src/lib/audience.js'
const B = 'https://chemistryarun-hub.github.io/neetcbtpractice/'
const r = await fetch(B); const html = await r.text()
console.log('CHECK index', r.status, r.headers.get('last-modified'), r.headers.get('cache-control'), r.headers.get('age'))
const seen = new Set(), todo = [...html.matchAll(/assets\/[\w.-]+\.js/g)].map(m => m[0])
while (todo.length) {
  const f = todo.pop(); if (seen.has(f)) continue; seen.add(f)
  const js = await (await fetch(B + f)).text()
  if (js.includes('class_filter, target_year, student_ids')) console.log('CHECK filter present in', f)
  for (const m of js.matchAll(/[\w-]+-[\w-]{8}\.js/g)) if (seen.size < 80) todo.push('assets/' + m[0])
}
const U = process.env.VITE_SUPABASE_URL, K = process.env.VITE_SUPABASE_ANON_KEY
const q = await fetch(`${U}/rest/v1/practice_papers?select=id,name,is_active,created_at,class_filter,target_year,student_ids&is_active=eq.true`, { headers: { apikey: K, Authorization: `Bearer ${K}` } })
const rows = await q.json()
console.log('CHECK query', q.status)
for (const p of rows) console.log('CHECK class12 sees', paperIsFor(p, { id: 'x', class: 'Class 12', neet_year: '2027', medium: 'en' }), p.name, JSON.stringify(p.class_filter), p.created_at)
