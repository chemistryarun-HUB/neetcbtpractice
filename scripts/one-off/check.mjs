// Read-only: are the audience columns there?
const U = process.env.VITE_SUPABASE_URL, K = process.env.VITE_SUPABASE_ANON_KEY
for (const [t, live] of [['online_papers', 'is_published'], ['practice_papers', 'is_active']]) {
  const r = await fetch(`${U}/rest/v1/${t}?select=${live},class_filter,target_year,student_ids`, { headers: { apikey: K, Authorization: `Bearer ${K}` } })
  const d = await r.json()
  console.log('CHECK', t, r.status, Array.isArray(d) ? `rows ${d.length} live ${d.filter(x => x[live]).length} student_ids set ${d.filter(x => x.student_ids).length}` : d.message)
}
