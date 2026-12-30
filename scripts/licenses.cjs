// Kurulu tüm paketlerin lisanslarını toplar, THIRD-PARTY-NOTICES.txt üretir.
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const lock = require(path.join(root, 'package-lock.json'))

const rows = []
for (const key of Object.keys(lock.packages)) {
  const dir = path.join(root, key)
  if (!key || !fs.existsSync(path.join(dir, 'package.json'))) continue
  // buffers (lisans belirtmiyor) yalnızca exceljs'in Node sürümünde kullanılır; uygulama tarayıcı sürümünü derler, pakete girmez.
  if (key.endsWith('node_modules/buffers')) continue
  const pkg = require(path.join(dir, 'package.json'))
  const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? (pkg.licenses ?? []).map((l) => l.type).join(' OR ')
  const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f) && fs.statSync(path.join(dir, f)).isFile())
  rows.push({ name: pkg.name, version: pkg.version, license: license || 'BELİRTİLMEMİŞ', text: file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : '', dev: !!lock.packages[key].dev })
}
const unique = [...new Map(rows.map((r) => [`${r.name}@${r.version}`, r])).values()].sort((a, b) => a.name.localeCompare(b.name))
const header = `LocalDevDesk third-party software notices

Where a component is offered under more than one license, LocalDevDesk uses it under:
- jszip: MIT
- pizzip: MIT
- dompurify: Apache-2.0
`
fs.writeFileSync(path.join(root, 'THIRD-PARTY-NOTICES.txt'),
  header + '\n----------\n\n' + unique.map((r) => `${r.name} ${r.version} (${r.license})\n\n${r.text}`).join('\n\n----------\n\n') + '\n')

const count = {}
for (const r of unique) count[r.license] = (count[r.license] ?? 0) + 1
console.log(count)
console.log('Dikkat:', unique.filter((r) => /GPL|SSPL|BUSL|Commons|BELİRTİLMEMİŞ|UNLICENSED|SEE LICENSE|NC/i.test(r.license)).map((r) => `${r.name}@${r.version}: ${r.license}`))
