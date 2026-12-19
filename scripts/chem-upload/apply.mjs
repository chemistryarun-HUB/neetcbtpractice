import fs from 'fs'
fs.mkdirSync('scripts/chem-upload/dump', { recursive: true })
const urls = fs.readFileSync('scripts/chem-upload/urls.txt','utf8').split('\n').filter(Boolean)
let ok=0
for (const u of urls) { const r = await fetch(u); if (!r.ok) { console.log('FAIL', u, r.status); continue }
  fs.writeFileSync('scripts/chem-upload/dump/'+u.split('/').pop(), Buffer.from(await r.arrayBuffer())); ok++ }
console.log('RESULT', ok, urls.length)
