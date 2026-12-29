import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import crypto from 'crypto'
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)
const dir = 'scripts/paper-make/'
const SRC = /^Aakash (CST|FTS|PST|N2|Momentum|Pre-NEET)/i
const rows = []
for (const [a, b] of [['NCU07', 'NCU08'], ['NBU17', 'NBU18'], ['NBU18', 'NBU19'], ['NBU19', 'NBU20']]) for (let f = 0; ; f += 500) { const { data, error } = await sb.from('questions').select('*').gte('qid', a).lt('qid', b).order('qid').range(f, f + 499); if (error) throw error; rows.push(...data.filter(r => SRC.test(r.source || '') && r.medium !== 'gu' && !/G$/.test(r.qid)).map(r => Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== null && v !== '')))); if (data.length < 500) break }
const cnt = {}
for (const r of rows) { const k = [r.qid.slice(0, 5), r.level, r.source.match(/^Aakash (\S+?)(-26|_26| |$)/)?.[1], r.difficulty_level, r.is_active ? 'act' : 'inact'].join('|'); cnt[k] = (cnt[k] || 0) + 1 }
for (const r of rows) { r._img = {}; for (const [k, v] of Object.entries(r)) if (/_image$/.test(k) && typeof v === 'string' && /^https?:/.test(v)) { try { r._img[k] = Buffer.from(await (await fetch(v)).arrayBuffer()).toString('base64') } catch (e) { r._img[k] = 'ERR' } } }
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12)
const c = crypto.createCipheriv('aes-256-gcm', key, iv)
const enc = Buffer.concat([c.update(JSON.stringify(rows)), c.final()])
const ek = crypto.publicEncrypt({ key: fs.readFileSync(dir + 'pub.pem'), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, key)
fs.mkdirSync(dir + 'dump', { recursive: true })
fs.writeFileSync(dir + 'dump/rows.enc', JSON.stringify({ ek: ek.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }))
fs.writeFileSync(dir + 'dump/result.json', JSON.stringify({ n: rows.length, cnt }))
