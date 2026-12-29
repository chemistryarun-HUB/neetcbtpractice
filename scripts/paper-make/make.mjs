import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const SRC = /^Aakash (CST|FTS|PST|N2|Momentum)/i
const o = []
for (let f = 0; ; f += 500) { const { data, error } = await sb.from('questions').select('*').gte('qid', 'NCU23').lt('qid', 'NCU24').order('qid').range(f, f + 499); if (error) throw error; o.push(...data.filter(r => SRC.test(r.source || ''))); if (data.length < 500) break }
const rows = o.map(r => Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== null && v !== '')))
for (const r of rows) { r._img = {}; for (const [k, v] of Object.entries(r)) if (/_image$/.test(k) && typeof v === 'string' && /^https?:/.test(v)) { try { const b = Buffer.from(await (await fetch(v)).arrayBuffer()); r._img[k] = b.toString('base64') } catch (e) { r._img[k] = 'ERR ' + e.message } } }
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12)
const c = crypto.createCipheriv('aes-256-gcm', key, iv)
const enc = Buffer.concat([c.update(JSON.stringify(rows)), c.final()])
const ek = crypto.publicEncrypt({ key: fs.readFileSync(dir + 'pub.pem'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, key)
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/rows.enc', JSON.stringify({ ek: ek.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }))
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify({ n: rows.length }))
