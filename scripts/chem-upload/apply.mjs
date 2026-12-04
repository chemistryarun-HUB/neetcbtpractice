import fs from 'fs'
const urls = JSON.parse(fs.readFileSync('scripts/chem-upload/miss.json', 'utf8'))
fs.mkdirSync('scripts/chem-upload/dump/img', { recursive: true })
let ok = 0, bad = []
for (const u of urls) {
  try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); fs.writeFileSync('scripts/chem-upload/dump/img/' + u.split('/').pop(), Buffer.from(await r.arrayBuffer())); ok++ } catch (e) { bad.push([u, String(e)]) }
}
fs.writeFileSync('scripts/chem-upload/dump/apply-result.json', JSON.stringify({ ok, bad }, null, 1))
console.log('RESULT', ok, bad.length)
