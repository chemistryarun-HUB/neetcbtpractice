import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import { recomputeAttempt, isSameAnswerChange } from '../../src/lib/regrade.js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/chem-upload/', rows = JSON.parse(fs.readFileSync(dir + 'rows.json', 'utf8')); fs.mkdirSync(dir + 'dump', { recursive: true })
const res = { inserted: [], failed: [], bad: [], list: [] }
const { data: qs, error: e0 } = await sb.from('questions').select('*').in('id', rows.map(r => r.id)); if (e0) throw e0
const { data: ch } = await sb.from('answer_key_changes').select('*').eq('status', 'pending')
const one = async r => {
  const q = qs.find(x => x.id === r.id)
  const { data, error } = await sb.from('test_attempts').select('id,question_ids,answers,score,correct_count,wrong_count,skipped_count,submitted_at').eq('submitted', true).contains('question_ids', [r.id])
  if (error) { res.failed.push([r.qid, error.message]); return }
  const c = ch.find(x => x.qid === r.qid), t = {}; let up = 0, down = 0, none = 0
  for (const a of data) {
    const s = a.answers || {}, was = (s.correct_ids || []).includes(r.id) ? 'right' : (s.wrong_ids || []).includes(r.id) ? 'wrong' : 'skip'
    const after = c && String(a.submitted_at) > c.changed_at ? 'after' : 'before', k = [s.responses?.[r.id] ?? '-', was, after].join(' | '); t[k] = (t[k] || 0) + 1
    const p = recomputeAttempt(a, { [r.id]: q }, new Set([r.id])); if (!p) none++; else if (p.patch.score > a.score) up++; else down++ }
  const { question, option1, option2, option3, option4, correct_option, option1_image, option2_image, question_image } = q
  res.list.push({ qid: r.qid, source: q.source, question, option1, option2, option3, option4, correct_option, option1_image, question_image, same: c ? isSameAnswerChange(c, q) : null, old: c?.old_correct_option, new: c?.new_correct_option, at: c?.changed_at, answers: t, up, down, none }) }
for (let i = 0; i < rows.length; i += 6) await Promise.all(rows.slice(i, i + 6).map(one))
fs.writeFileSync(dir + 'dump/apply-result.json', JSON.stringify(res, null, 1))
