// The bundled reader data, checked against REAL Qur'anic references (Madinah Mushaf, Hafs, 604 pages), not against itself.
import test from 'node:test'
import assert from 'node:assert/strict'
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
