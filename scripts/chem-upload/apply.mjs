import fs from 'fs'
const rows = JSON.parse(fs.readFileSync('scripts/chem-upload/urls.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump/img', { recursive: true })
const res = { ok: 0, fail: [] }
async function one(u) {
  for (let t = 0; t < 3; t++) try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status); fs.writeFileSync('scripts/chem-upload/dump/img/' + u.split('/').pop(), Buffer.from(await r.arrayBuffer())); res.ok++; return }
  catch (e) { if (t === 2) res.fail.push([u, e.message]) }
}
for (let i = 0; i < rows.length; i += 8) await Promise.all(rows.slice(i, i + 8).map(one))
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify(res))
console.log(res.ok, res.fail.length)
