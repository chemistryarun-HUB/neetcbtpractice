import { createClient } from '@supabase/supabase-js'
import fs from 'fs'; import crypto from 'crypto'
import { scorePaper } from '../../src/lib/practicePapers.js'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/', res = { changed: [] }
fs.mkdirSync(dir + 'dump', { recursive: true })
try {
  const p = await sb.from('practice_papers').select('*').eq('name', 'Electron Displacement Effects').single(); if (p.error) throw p.error
  if (p.data.answer_key['26'] !== '1') throw new Error('key not fixed')
  const a = await sb.from('practice_paper_attempts').select('*').eq('paper_id', p.data.id); if (a.error) throw a.error
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([c.update(JSON.stringify(a.data)), c.final()])
  const ek = crypto.publicEncrypt({ key: fs.readFileSync(dir + 'pub.pem'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, key)
  fs.writeFileSync(dir + 'dump/backup.enc', JSON.stringify({ ek: ek.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }))
  res.n = a.data.length; res.q26 = a.data.map(x => (x.responses || {})['26'] ?? null)
  for (const x of a.data) {
    const r = scorePaper(p.data, x.responses || {})
    if (r.score !== x.score || r.correct !== x.correct_count || r.wrong !== x.wrong_count || r.skipped !== x.skipped_count) {
      const u = await sb.from('practice_paper_attempts').update({ score: r.score, correct_count: r.correct, wrong_count: r.wrong, skipped_count: r.skipped, subject_breakdown: r.subject_breakdown }).eq('id', x.id).select('score').single()
      if (u.error) throw u.error
      res.changed.push([x.score, u.data.score])
    }
  }
} catch (e) { res.err = e.message }
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify(res))
