import { createClient } from '@supabase/supabase-js'
import fs from 'fs'; import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/', rows = []
const cols = 'qid,level,question,option1,option2,option3,option4,correct_option,difficulty_level,source,question_type,is_active,medium,question_image,option1_image'
for (const [a, b] of [['NCU10', 'NCU11'], ['NPU14', 'NPU15']]) for (let f = 0; ; f += 500) { const { data, error } = await sb.from('questions').select(cols).gte('qid', a).lt('qid', b).order('qid').range(f, f + 499); if (error) throw error; rows.push(...data.filter(r => /^Aakash/i.test(r.source || '') && r.is_active && (r.medium || 'en') === 'en' && !/G$/.test(r.qid))); if (data.length < 500) break }
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv)
const enc = Buffer.concat([c.update(JSON.stringify(rows)), c.final()])
const ek = crypto.publicEncrypt({ key: fs.readFileSync(dir + 'pub.pem'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, key)
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/rows.enc', JSON.stringify({ ek: ek.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }))
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify({ n: rows.length }))
