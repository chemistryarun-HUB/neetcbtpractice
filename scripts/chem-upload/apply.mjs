import fs from 'fs'
const rows = JSON.parse(fs.readFileSync('scripts/chem-upload/urls.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump/img', { recursive: true })
const res = { ok: 0, fail: [] }
for (const u of rows) {
  try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); fs.writeFileSync('scripts/chem-upload/dump/img/' + u.split('/').pop(), Buffer.from(await r.arrayBuffer())); res.ok++ }
  catch (e) { res.fail.push([u, e.message]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res))
console.log(res.ok, res.fail.length)
