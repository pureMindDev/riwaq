// Builds the bundled reader data (backend/data/mushaf/*.json). Run only when the data needs regenerating; the result is committed.
//
//   node scripts/build-mushaf-data.mjs --text=uthmani-export.json --names=path/to/quran-json/dist/chapters/en [--out=data/mushaf]
//
// Sources (see docs/READER.md for how each was checked):
//   * Page, Juz and Hizb-quarter starts: the `quran-meta` package (MIT), Hafs, Madinah Mushaf, 604 pages. Resolved from the current
//     directory's node_modules (npm i quran-meta@7.0.0 where you run this).
//   * Uthmani text: exported from the `quran-transcript` Python package (MIT) with Aya(s, a).get().uthmani, as
//     { "1": ["verse 1", ...], ..., "114": [...] }.
//   * Surah names and meanings: `quran-json` chapters/en (CC-BY-4.0).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const textPath = arg('text')
const namesDir = arg('names')
const outDir = arg('out') || 'data/mushaf'
if (!textPath || !namesDir) { console.error('Usage: --text=<export.json> --names=<chapters/en dir> [--out=<dir>]'); process.exit(2) }

const req = createRequire(path.join(process.cwd(), 'x.js'))
const meta = await import(pathToFileURL(req.resolve('quran-meta/hafs')).href)

const text = JSON.parse(readFileSync(textPath, 'utf8'))
const verses = []
for (let s = 1; s <= 114; s++) {
  const list = text[String(s)]
  if (!Array.isArray(list) || list.length !== meta.getSurahMeta(s).ayahCount) throw new Error(`surah ${s}: text has ${list?.length} verses, expected ${meta.getSurahMeta(s).ayahCount}`)
  for (const t of list) if (typeof t !== 'string' || !t.trim()) throw new Error(`surah ${s}: an empty verse`)
  verses.push(list)
}

const pages = Array.from({ length: 604 }, (_, i) => meta.getPageMeta(i + 1).first)
const juz = Array.from({ length: 30 }, (_, i) => meta.getJuzMeta(i + 1).first)
const rub = Array.from({ length: 240 }, (_, i) => meta.getRubAlHizbMeta(i + 1).first)
const surahs = Array.from({ length: 114 }, (_, i) => {
  const d = JSON.parse(readFileSync(path.join(namesDir, `${i + 1}.json`), 'utf8'))
  if (d.id !== i + 1 || d.total_verses !== verses[i].length) throw new Error(`names file ${i + 1} does not match`)
  return { id: i + 1, nameArabic: `سورة ${d.name}`, nameSimple: d.transliteration, translatedName: d.translation, versesCount: d.total_verses, revelationPlace: d.type === 'meccan' ? 'makkah' : 'madinah' }
})

mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'uthmani.json'), JSON.stringify(verses))
writeFileSync(path.join(outDir, 'layout.json'), JSON.stringify({ source: 'quran-meta 7.0.0 (Hafs, Madinah Mushaf, 604 pages)', pages, juz, rub, surahs }))
console.log(`Wrote ${outDir}: ${verses.reduce((a, v) => a + v.length, 0)} verses, ${pages.length} pages, ${juz.length} juz, ${rub.length} quarters, ${surahs.length} surahs.`)
