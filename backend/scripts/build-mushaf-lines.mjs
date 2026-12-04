// Builds data/mushaf/lines.json: where the printed Madinah Mushaf breaks each of its 604 pages into lines.
//
//   node scripts/build-mushaf-lines.mjs --pkg=<dir of the unpacked quran-madina-html npm package> [--out=data/mushaf]
//
// Source: the `quran-madina-html` package (Waqf General Public License 2.0, https://github.com/tarekeldeeb/quran-madina-html),
// its "Madina-1405H" database: the page, line, and text of the 1405H print of the Madinah Mushaf. Only the POSITIONS of the line
// breaks are taken from it. The words themselves stay Riwaq's verified text (uthmani.json): each printed line is matched to our
// words by counting letters, and the script stops if any line does not end exactly on one of our word boundaries.
//
// A page is a list of rows in print order: a number (= how many tokens the line holds; a token is a word, or a verse-end marker),
// "hN" (the heading of Surah N), or "b" (the Bismillah line). `npm pack quran-madina-html@2.2.2` then untar it to get --pkg.
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const pkg = arg('pkg')
const out = arg('out') || 'data/mushaf'
if (!pkg) { console.error('Usage: --pkg=<unpacked quran-madina-html dir> [--out=<dir>]'); process.exit(2) }

const text = JSON.parse(readFileSync(path.join(out, 'uthmani.json'), 'utf8'))
const layout = JSON.parse(readFileSync(path.join(out, 'layout.json'), 'utf8'))

// Letters only: no marks, no tatweel, no spaces; look-alike letters folded. Used ONLY to compare two spellings, never shown.
export const letters = (t) => t.normalize('NFC')
  .replace(/[ؐ-ًؚ-ٰٟـۖ-ۭ࣓-ࣿ͏͠-ͯ‎‏\s۞۩۝؀-؅]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/[ؤئ]/g, 'ء').replace(/[ةه]/g, 'ه')
const BISM = letters('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')

// ---- the print, as rows of tokens per page
const dir = path.join(pkg, 'assets/db/v2/Madina-1405H')
const printed = {}
for (let j = 1; j <= 30; j++) {
  const f = JSON.parse(readFileSync(path.join(dir, `juz-${String(j).padStart(2, '0')}.json`), 'utf8'))
  for (const [, , page, chunks] of f.d) {
    for (const c of chunks) {
      if (!c.t) continue
      const row = ((printed[page] ??= {})[c.l] ??= { toks: [] })
      if (/^سُ?ورَ?ةُ?\s/.test(c.t) || c.t.startsWith('سُورَةُ')) { row.heading = true; continue }
      for (const t of c.t.split(' ').filter(Boolean)) row.toks.push(/^۝/.test(t) ? { marker: true } : { t })
    }
  }
}

// ---- our tokens per page (words, then an end marker per verse)
const counts = layout.surahs.map((s) => s.versesCount)
const flat = []
counts.forEach((c, s) => { for (let v = 1; v <= c; v++) flat.push([s + 1, v]) })
const idOf = (s, a) => counts.slice(0, s - 1).reduce((x, y) => x + y, 0) + a - 1
const ourTokens = (p) => {
  const from = idOf(...layout.pages[p - 1]); const to = p < 604 ? idOf(...layout.pages[p]) : flat.length
  const toks = []
  for (const [s, v] of flat.slice(from, to)) {
    for (const t of text[s - 1][v - 1].split(' ').filter(Boolean)) toks.push({ n: letters(t).length, s, v })
    toks.push({ marker: true, n: 0, s, v })
  }
  return toks
}

const pages = []
for (let p = 1; p <= 604; p++) {
  const page = printed[p]
  if (!page) throw new Error(`page ${p}: not in the print data`)
  const rows = []
  for (const ln of Object.keys(page).map(Number).sort((a, b) => a - b)) {
    const L = page[ln]
    if (L.heading) { rows.push({ k: 'h' }); continue }
    let toks = L.toks
    const n = toks.filter((t) => !t.marker).map((t) => letters(t.t)).join('').length
    if (!toks.some((t) => t.marker) && toks.filter((t) => !t.marker).map((t) => letters(t.t)).join('') === BISM) { rows.push({ k: 'b' }); continue }
    // in this database a verse marker that ends a line is stored at the start of the next one; in print it ends the line
    if (toks[0]?.marker) { const prev = [...rows].reverse().find((r) => r.k === 't'); if (!prev) throw new Error(`page ${p}: a marker starts the page`); prev.marker = true; toks = toks.slice(1) }
    rows.push({ k: 't', n, marker: toks.length > 0 && toks.at(-1).marker === true })
  }
  const ours = ourTokens(p)
  let i = 0
  const spec = []
  for (const r of rows) {
    if (r.k !== 't') { spec.push({ k: r.k }); continue }
    let got = 0; const start = i
    while (i < ours.length && got < r.n) { if (!ours[i].marker) got += ours[i].n; i++ }
    if (got !== r.n) throw new Error(`page ${p}: a printed line ends inside one of our words (needs ${r.n} letters, got ${got})`)
    if (r.marker) { if (!ours[i]?.marker) throw new Error(`page ${p}: expected a verse marker at a line end`); i++ } else if (ours[i]?.marker) throw new Error(`page ${p}: a verse marker would start a line`)
    spec.push({ k: 't', count: i - start, first: ours[start] })
  }
  if (i !== ours.length) throw new Error(`page ${p}: ${ours.length - i} of our tokens are not on any printed line`)
  pages.push({ spec, ours })
}

// ---- headings: each names the Surah whose first verse comes next
const result = []
let headings = 0
pages.forEach(({ spec }, pi) => {
  const rowsOut = spec.map((r, ri) => {
    if (r.k === 't') return r.count
    if (r.k === 'b') return 'b'
    let next = spec.slice(ri + 1).find((x) => x.k === 't')
    if (!next && pi < 603) next = pages[pi + 1].spec.find((x) => x.k === 't')
    if (!next || next.first.v !== 1) throw new Error(`page ${pi + 1}: a Surah heading is not followed by verse 1`)
    headings++
    return `h${next.first.s}`
  })
  result.push(rowsOut)
})
if (headings !== 114) throw new Error(`expected 114 Surah headings, found ${headings}`)
const lineCounts = result.map((r) => r.length)
if (lineCounts.some((n, i) => n !== (i < 2 ? 8 : 15))) throw new Error('every page should have 15 lines (8 on pages 1 and 2)')

const file = path.join(out, 'lines.json')
writeFileSync(file, JSON.stringify({ source: 'quran-madina-html 2.2.2, Madina-1405H database (Waqf General Public License 2.0): positions of the printed line breaks only', pages: result }))
console.log(`Wrote ${file}: ${result.length} pages, ${headings} Surah headings.`)
