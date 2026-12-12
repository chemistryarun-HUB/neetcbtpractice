// Read-only dump of board-paper tables for an offline quality check.
import fs from 'node:fs'
const URL = process.env.SB_URL, KEY = process.env.SB_KEY
const h = { apikey: KEY, Authorization: `Bearer ${KEY}` }
async function all(table) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${URL}/rest/v1/${table}?select=*&order=id`, { headers: { ...h, Range: `${from}-${from + 999}` } })
    if (!r.ok) throw new Error(table + ' ' + r.status + ' ' + await r.text())
    const rows = await r.json(); out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}
fs.mkdirSync('out', { recursive: true })
for (const t of ['gseb_papers', 'gseb_questions', 'gseb_subjective']) {
  const rows = await all(t)
  fs.writeFileSync(`out/${t}.json`, JSON.stringify(rows))
  console.log(t, rows.length)
}
