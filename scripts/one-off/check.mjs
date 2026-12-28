// Read-only: audience of the published papers and the class of those who started them. No names.
const U = process.env.VITE_SUPABASE_URL, K = process.env.VITE_SUPABASE_ANON_KEY
const get = async q => (await fetch(`${U}/rest/v1/${q}`, { headers: { apikey: K, Authorization: `Bearer ${K}` } })).json()
const papers = await get('online_papers?select=id,title,is_published,class_filter,target_year,student_ids,created_at')
const atts = await get('online_paper_attempts?select=paper_id,submitted,score,started_at,submitted_at,students(class,neet_year,medium)')
for (const p of papers) {
  const a = atts.filter(x => x.paper_id === p.id)
  if (!p.is_published && !a.length) continue
  console.log('CHECK', p.title, '| live', p.is_published, '| class', p.class_filter, '| year', p.target_year, '| chosen', p.student_ids?.length ?? null)
  for (const x of a) console.log('CHECK   ', x.students?.class, x.students?.neet_year, x.submitted, x.score, x.started_at, x.submitted_at)
}
for (const p of await get('practice_papers?select=name,is_active,class_filter,target_year,student_ids&is_active=is.true')) console.log('CHECK OMR', p.name, p.class_filter, p.target_year, p.student_ids?.length ?? null)
const st = await get('students?select=class,is_active')
const c = {}; for (const s of st) c[`${s.class}/${s.is_active}`] = (c[`${s.class}/${s.is_active}`] || 0) + 1
console.log('CHECK classes', JSON.stringify(c))
