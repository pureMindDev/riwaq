// Checks the bundled data against an INDEPENDENT copy of the Madinah Mushaf layout, page by page. The copy is not bundled (it has no
// licence); fetch it yourself, e.g. the files page-001.json .. page-604.json of github.com/zonetecde/mushaf-layout (mushaf/ folder).
//
//   node scripts/verify-mushaf-oracle.mjs --pages=<dir with page-001.json ..> [--data=data/mushaf]
//
// For every page it compares: (1) the verses on the page, (2) the letters of every verse, (3) the line structure: which lines are
// Surah headings / Bismillah / text, and how many letters each text line holds. It prints every difference and exits 1 if any.
import { readFileSync } from 'node:fs'
import path from 'node:path'

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const dir = arg('pages'); const data = arg('data') || 'data/mushaf'
if (!dir) { console.error('Usage: --pages=<dir> [--data=<dir>]'); process.exit(2) }
const text = JSON.parse(readFileSync(path.join(data, 'uthmani.json'), 'utf8'))
const layout = JSON.parse(readFileSync(path.join(data, 'layout.json'), 'utf8'))
const lines = JSON.parse(readFileSync(path.join(data, 'lines.json'), 'utf8')).pages
const letters = (t) => t.normalize('NFC').replace(/[ؐ-ًؚ-ٰٟـۖ-ۭ࣓-ࣿ͏͠-ͯ‎‏\s۞۩۝؀-؅٠-٩]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/[ؤئ]/g, 'ء').replace(/[ةه]/g, 'ه')
const counts = layout.surahs.map((s) => s.versesCount)
const at = (s, a) => counts.slice(0, s - 1).reduce((x, y) => x + y, 0) + a - 1
const flat = []; counts.forEach((c, s) => { for (let v = 1; v <= c; v++) flat.push(`${s + 1}:${v}`) })

const diffs = { verses: [], letters: [], lines: [] }
for (let p = 1; p <= 604; p++) {
  const o = JSON.parse(readFileSync(path.join(dir, `page-${String(p).padStart(3, '0')}.json`), 'utf8')).lines
  const from = at(...layout.pages[p - 1]); const to = p < 604 ? at(...layout.pages[p]) : flat.length
  const mine = flat.slice(from, to)
  const words = o.filter((l) => l.type === 'text').flatMap((l) => l.words)
  const theirs = [...new Set(words.map((w) => w.location.split(':').slice(0, 2).join(':')))]
  if (theirs.join() !== mine.join()) diffs.verses.push(p)
  const byVerse = {}
  for (const w of words) { const k = w.location.split(':').slice(0, 2).join(':'); byVerse[k] = (byVerse[k] || '') + letters(w.word) }
  for (const k of theirs) { const [s, v] = k.split(':').map(Number); if (letters(text[s - 1][v - 1]) !== byVerse[k]) diffs.letters.push(k) }
  const theirRows = o.map((l) => (l.type === 'text' ? letters(l.words.map((w) => w.word).join(' ')).length : l.type === 'surah-header' ? 'h' : 'b'))
  // my rows: text lines' letter counts, rebuilt from my own words and the stored token counts
  const toks = []
  for (const k of mine) { const [s, v] = k.split(':').map(Number); text[s - 1][v - 1].split(' ').filter(Boolean).forEach((w) => toks.push(letters(w).length)); toks.push(null) }
  let i = 0
  const myRows = lines[p - 1].map((r) => { if (typeof r !== 'number') return r[0]; let n = 0; for (let j = 0; j < r; j++) n += toks[i++] || 0; return n })
  if (myRows.length !== theirRows.length || myRows.some((x, j) => x !== theirRows[j])) diffs.lines.push(p)
}
console.log(`pages with different verses: ${diffs.verses.length}${diffs.verses.length ? ' (' + diffs.verses.join(',') + ')' : ''}`)
console.log(`verses whose letters differ: ${diffs.letters.length}${diffs.letters.length ? ' (' + diffs.letters.join(',') + ')' : ''}`)
console.log(`pages whose line structure differs: ${diffs.lines.length}${diffs.lines.length ? ' (' + diffs.lines.join(',') + ')' : ''}`)
process.exit(diffs.verses.length + diffs.letters.length + diffs.lines.length ? 1 : 0)
