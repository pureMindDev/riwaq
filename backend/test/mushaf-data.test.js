// The bundled reader data, checked against REAL Qur'anic references (Madinah Mushaf, Hafs, 604 pages), not against itself.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createMushafData } from '../services/mushafData.js'

const m = createMushafData()
const where = (s, v) => m.locate(s, v)

test('the data is complete: 6,236 verses, and the 604 pages cover every verse exactly once, in order', () => {
  assert.equal(m.totalVerses, 6236)
  const seen = []
  for (let n = 1; n <= 604; n++) {
    const p = m.page(n)
    assert.ok(p.verses.length > 0, `page ${n} is empty`)
    assert.ok(p.verses.every((v) => v.text && v.text.trim()), `page ${n} has an empty verse`)
    for (const v of p.verses) seen.push(`${v.surah}:${v.verse}`)
  }
  assert.equal(seen.length, 6236)
  assert.equal(new Set(seen).size, 6236)
  const idx = m.index()
  const expected = []
  for (const s of idx.surahs) for (let v = 1; v <= s.versesCount; v++) expected.push(`${s.id}:${v}`)
  assert.deepEqual(seen, expected, 'verse order is the Qur’an’s order')
})

test('Surah sizes are right', () => {
  const sizes = Object.fromEntries(m.index().surahs.map((s) => [s.id, s.versesCount]))
  const known = { 1: 7, 2: 286, 3: 200, 4: 176, 9: 129, 18: 110, 36: 83, 55: 78, 67: 30, 112: 4, 113: 5, 114: 6 }
  for (const [id, n] of Object.entries(known)) assert.equal(sizes[id], n, `Surah ${id}`)
})

test('the first and last pages, and the pages of well-known verses', () => {
  const p1 = m.page(1)
  assert.deepEqual([p1.verses[0].verseKey, p1.verses.at(-1).verseKey], ['1:1', '1:7'])
  assert.equal(m.page(2).verses[0].verseKey, '2:1')
  assert.equal(m.page(3).verses[0].verseKey, '2:6')
  const last = m.page(604)
  assert.deepEqual([last.verses[0].verseKey, last.verses.at(-1).verseKey], ['112:1', '114:6'])
  assert.equal(where(2, 255).page, 42, 'Ayat al-Kursi')
  assert.equal(where(2, 286).page, 49, 'end of Al-Baqarah')
  assert.equal(where(2, 285).page, 49)
  assert.equal(where(1, 1).page, 1)
  assert.equal(where(114, 6).page, 604)
})

test('Surahs begin on the pages they do in the Madinah Mushaf', () => {
  const begins = { 2: 2, 3: 50, 4: 77, 5: 106, 6: 128, 7: 151, 9: 187, 18: 293, 19: 305, 36: 440, 55: 531, 56: 534, 67: 562, 78: 582, 112: 604 }
  const idx = Object.fromEntries(m.index().surahs.map((s) => [s.id, s.startPage]))
  for (const [s, page] of Object.entries(begins)) assert.equal(idx[s], page, `Surah ${s}`)
})

test('Juz begin at the right verse and page', () => {
  const juz = m.index().juzs
  assert.equal(juz.length, 30)
  const known = { 1: ['1:1', 1], 2: ['2:142', 22], 3: ['2:253', 42], 15: ['17:1', 282], 18: ['23:1', 342], 29: ['67:1', 562], 30: ['78:1', 582] }
  for (const [j, [key, page]] of Object.entries(known)) {
    assert.equal(`${juz[j - 1].surah}:${juz[j - 1].verse}`, key, `Juz ${j} first verse`)
    assert.equal(juz[j - 1].startPage, page, `Juz ${j} page`)
  }
  assert.equal(where(2, 141).juz, 1)
  assert.equal(where(2, 142).juz, 2)
  assert.equal(where(114, 1).juz, 30)
})

test('Hizb: 60 of them, the first running 1:1 to 2:74', () => {
  const h = m.index().hizbs
  assert.equal(h.length, 60)
  assert.deepEqual([h[0].surah, h[0].verse, h[0].startPage], [1, 1, 1])
  assert.deepEqual([h[1].surah, h[1].verse], [2, 75])
  assert.equal(where(2, 74).hizb, 1)
  assert.equal(where(2, 75).hizb, 2)
  assert.equal(where(114, 6).hizb, 60)
})

test('a page reports the Hizb of each verse, so a change in the middle of a page is visible', () => {
  const p = m.page(11) // begins at 2:70; Hizb 2 begins in the middle of it, at 2:75
  assert.equal(p.verses[0].verseKey, '2:70')
  assert.equal(p.verses.find((v) => v.verseKey === '2:74').hizb, 1)
  assert.equal(p.verses.find((v) => v.verseKey === '2:75').hizb, 2)
  assert.equal(p.hizb, 1)
})

test('Juz begin at the start of a page (as in the Madinah Mushaf), so a page has one Juz except at a few boundaries', () => {
  assert.equal(m.page(22).verses[0].verseKey, '2:142')
  assert.equal(m.page(22).juz, 2)
  assert.equal(m.page(21).verses.at(-1).verseKey, '2:141')
})

test('Surah names come with the data', () => {
  const k = m.index().surahs[17]
  assert.deepEqual([k.id, k.nameSimple, k.translatedName, k.versesCount, k.revelationPlace, k.startPage], [18, 'Al-Kahf', 'The Cave', 110, 'makkah', 293])
  assert.equal(m.index().surahs[0].nameArabic, 'سورة الفاتحة')
})

test('bad requests are refused, not guessed', () => {
  for (const n of [0, 605, 1.5, NaN, '3']) assert.throws(() => m.page(n), /Page must be/)
  assert.throws(() => m.locate(115, 1), /Surah must be/)
  assert.throws(() => m.locate(1, 8), /Surah 1 has verses 1 to 7/)
  assert.throws(() => m.locate(2, 0), /Surah 2 has verses/)
})

test('it refuses to start on data that is not the Qur’an’s shape', () => {
  assert.throws(() => createMushafData({ text: [['a']], layout: { pages: [], juz: [], rub: [], surahs: [] } }), /114 Surahs/)
})

test('printed lines: every page rebuilds its own text exactly, with 15 lines (8 on pages 1 and 2) and 114 Surah headings in all', () => {
  let headings = 0
  for (let n = 1; n <= 604; n++) {
    const p = m.page(n)
    assert.equal(p.linesSource, 'printed')
    const lines = p.rows.filter((r) => r.kind === 'line')
    const heads = p.rows.filter((r) => r.kind === 'surah')
    headings += heads.length
    assert.equal(p.rows.length, n <= 2 ? 8 : 15, `page ${n} row count`)
    // words in line order are the page's words in verse order, with nothing added, dropped or moved
    const fromLines = lines.flatMap((l) => l.words).map((w) => `${w.verseKey}#${w.position}`)
    const fromText = p.verses.flatMap((v) => [...v.text.split(' ').filter(Boolean).map((_, i) => `${v.verseKey}#${i + 1}`), `${v.verseKey}#0`])
    assert.deepEqual(fromLines, fromText, `page ${n}`)
    assert.equal(lines.flatMap((l) => l.words).filter((w) => w.type === 'word').map((w) => w.text).join(' '), p.verses.map((v) => v.text).join(' '), `page ${n} text`)
    assert.ok(lines.every((l) => l.words.length > 0 && l.words[0].type === 'word'), `page ${n}: a line never starts with a verse marker`)
  }
  assert.equal(headings, 114)
})

test('printed lines: known pages (checked against the independent layout, see docs/READER.md)', () => {
  const rows = (n) => m.page(n).rows.map((r) => (r.kind === 'line' ? r.words.length : r.kind === 'surah' ? `h${r.surah}` : 'b'))
  assert.deepEqual(rows(1), ['h1', 5, 5, 7, 6, 6, 4, 3])
  assert.deepEqual(rows(2).slice(0, 3), ['h2', 'b', 8])
  assert.equal(m.page(42).rows[0].words[0].verseKey, '2:253')
  assert.equal(m.page(42).rows[0].words.length, 10, 'page 42 line 1 has the 10 words the printed line has')
  assert.equal(rows(77)[0], 'b', 'An-Nisa: the heading is the last line of page 76, the Bismillah starts page 77')
  assert.equal(rows(76).at(-1), 'h4')
  const last = m.page(604).rows.filter((r) => r.kind === 'line').at(-1)
  assert.deepEqual([last.words.at(-1).verseKey, last.center], ['114:6', true], 'the last line ends the Qur’an, centred')
})

test('printed lines that do not match the text are refused at start-up, never shown', () => {
  const lines = JSON.parse(JSON.stringify(JSON.parse(readFileSync(new URL('../data/mushaf/lines.json', import.meta.url), 'utf8'))))
  lines.pages[41][0] += 1
  assert.throws(() => createMushafData({ lines }), /printed lines of page 42/)
})

test("the 556 Ruku': every verse belongs to one, in order, none skipped, and each Surah starts a new one", () => {
  const idx = m.index()
  assert.equal(idx.rukus.length, 556)
  assert.deepEqual(idx.rukus[0], { ruku: 1, surah: 1, verse: 1, startPage: 1 })
  assert.deepEqual([idx.rukus[1].surah, idx.rukus[1].verse], [2, 1], "Al-Baqarah begins Ruku' 2")
  let prev = 0
  for (let n = 1; n <= 604; n++) {
    for (const v of m.page(n).verses) {
      assert.ok(Number.isInteger(v.ruku), `${v.verseKey} has no Ruku'`)
      assert.ok(v.ruku === prev || v.ruku === prev + 1, `${v.verseKey}: Ruku' jumps from ${prev} to ${v.ruku}`)
      prev = v.ruku
    }
  }
  assert.equal(prev, 556)
  assert.equal(where(114, 6).ruku, 556)
  assert.equal(where(1, 1).ruku, 1)
  for (const s of idx.surahs) assert.ok(idx.rukus.some((r) => r.surah === s.id && r.verse === 1), `Surah ${s.id} starts a Ruku'`)
  assert.equal(idx.rukus.filter((r) => r.surah === 2).length, 40, 'Al-Baqarah has 40 Ruku')
})
