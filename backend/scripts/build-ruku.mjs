// Builds backend/data/mushaf/ruku.json: the verse each of the 556 Ruku' (the reading sections used in many printed Qur'ans) begins with.
//   cd <a folder with: npm i quran-meta@7.0.0>  &&  node <repo>/backend/scripts/build-ruku.mjs --out=<repo>/backend/data/mushaf
// Source: the `quran-meta` package (MIT), Hafs. Nothing is guessed: the numbers below are checked before anything is written.
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const outDir = arg('out') || 'data/mushaf'
const req = createRequire(path.join(process.cwd(), 'x.js'))
const meta = await import(pathToFileURL(req.resolve('quran-meta/hafs')).href)

const starts = []
let prevLast = 0
for (let n = 1; n <= 556; n++) {
  const r = meta.getRukuMeta(n)
  if (r.rukuNum !== n) throw new Error(`ruku ${n}: unexpected number ${r.rukuNum}`)
  if (r.firstAyahId !== prevLast + 1) throw new Error(`ruku ${n}: does not follow the one before it`)
  prevLast = r.lastAyahId
  starts.push(r.first)
}
if (prevLast !== 6236) throw new Error(`the Ruku' cover ${prevLast} verses, expected 6236`)
// every Surah begins a new Ruku', and Al-Baqarah has 40 of them
const first = new Set(starts.map(([s, v]) => `${s}:${v}`))
for (let s = 1; s <= 114; s++) if (!first.has(`${s}:1`)) throw new Error(`Surah ${s} does not begin a Ruku'`)
const baqarah = starts.filter(([s]) => s === 2).length
if (baqarah !== 40) throw new Error(`Al-Baqarah has ${baqarah} Ruku', expected 40`)

mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'ruku.json'), `${JSON.stringify(starts)}\n`)
console.log(`wrote ${starts.length} Ruku' starts to ${path.join(outDir, 'ruku.json')}`)
