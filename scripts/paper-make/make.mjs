import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const cols = 'id,qid,subject,unit,level,medium,is_active,is_published,review_status,difficulty_level,source,question_text,option1,option2,option3,option4,correct_option,question_image'
const all = async (pre) => { const o = []; for (let f = 0; ; f += 1000) { const { data, error } = await sb.from('questions').select(cols).like('qid', pre + '%').ilike('source', 'Aakash Module%').range(f, f + 999); if (error) throw error; o.push(...data); if (data.length < 1000) break } return o }
const rows = [...await all('NCU10'), ...await all('NPU14')]
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12)
const c = crypto.createCipheriv('aes-256-gcm', key, iv)
const enc = Buffer.concat([c.update(JSON.stringify(rows)), c.final()])
const ek = crypto.publicEncrypt({ key: fs.readFileSync(dir + 'pub.pem'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, key)
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/rows.enc', JSON.stringify({ ek: ek.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }))
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify({ n: rows.length }))
