import { createClient } from '@supabase/supabase-js'
import fs from 'fs'; import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const SRC = /^Aakash (CST|FTS|PST|N2|Momentum|Pre-NEET)/i
const rows = []
for (const [a, b] of [['NPU14', 'NPU15'], ['NCU05', 'NCU06'], ['NBU11', 'NBU12'], ['NBU19', 'NBU20']]) for (let f = 0; ; f += 500) { const { data, error } = await sb.from('questions').select('*').gte('qid', a).lt('qid', b).order('qid').range(f, f + 499); if (error) throw error; rows.push(...data.filter(r => SRC.test(r.source || '') && r.is_active && (r.medium || 'en') === 'en' && !/G$/.test(r.qid)).map(r => Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== null && v !== '')))); if (data.length < 500) break }
const jobs = []; for (const r of rows) { r._img = {}; for (const [k, v] of Object.entries(r)) if (/_image$/.test(k) && typeof v === 'string' && /^https?:/.test(v)) jobs.push([r, k, v]) }
for (let i = 0; i < jobs.length; i += 25) await Promise.all(jobs.slice(i, i + 25).map(async ([r, k, v]) => { try { r._img[k] = Buffer.from(await (await fetch(v)).arrayBuffer()).toString('base64') } catch (e) { r._img[k] = 'ERR' } }))
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv)
const enc = Buffer.concat([c.update(JSON.stringify(rows)), c.final()])
const ek = crypto.publicEncrypt({ key: fs.readFileSync(dir + 'pub.pem'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, key)
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/rows.enc', JSON.stringify({ ek: ek.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }))
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify({ n: rows.length, imgs: jobs.length }))
