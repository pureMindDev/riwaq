import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPageItems, surahsOnPage, firstWordFlags, fontName, fontUrl, arabicNumber } from './mushaf.js'

const w = (verseKey, position, type = 'word') => ({ verseKey, position, type, glyph: 'x', text: 't' })
const chapters = { 1: { nameArabic: 'سورة الفاتحة', nameSimple: 'Al-Fatihah', versesCount: 7 }, 2: { nameArabic: 'سورة البقرة', nameSimple: 'Al-Baqarah', versesCount: 286 }, 9: { nameArabic: 'سورة التوبة', nameSimple: 'At-Tawbah', versesCount: 129 }, 112: { nameArabic: 'سورة الإخلاص', nameSimple: 'Al-Ikhlas', versesCount: 4 } }
const byId = (id) => chapters[id]

test('font names and urls follow the documented pattern', () => {
  assert.equal(fontName(7), 'QCFv1_p007'); assert.equal(fontName(604), 'QCFv1_p604')
  assert.equal(fontUrl(45), 'https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/p045.woff2')
})
test('Arabic-Indic numerals', () => assert.equal(arabicNumber(604), '٦٠٤'))

test('a Surah heading and Bismillah are added where verse 1 begins, except Al-Fatihah (no separate Bismillah) and At-Tawbah (none)', () => {
  const kinds = (lines) => buildPageItems(lines, byId).map((i) => i.kind)
  assert.deepEqual(kinds([{ line: 1, surahStart: 1, words: [w('1:1', 1)] }, { line: 2, words: [w('1:1', 2)] }]), ['surah', 'line', 'line'])
  assert.deepEqual(kinds([{ line: 1, surahStart: 2, words: [w('2:1', 1)] }]), ['surah', 'bismillah', 'line'])
  assert.deepEqual(kinds([{ line: 1, surahStart: 9, words: [w('9:1', 1)] }]), ['surah', 'line'])
  assert.equal(buildPageItems([{ line: 1, surahStart: 2, words: [w('2:1', 1)] }], byId)[0].name, 'سورة البقرة')
})
test('an unknown Surah still gets a heading, not a crash', () => {
  const [h] = buildPageItems([{ line: 1, surahStart: 77, words: [w('77:1', 1)] }], () => null)
  assert.equal(h.kind, 'surah'); assert.equal(h.nameSimple, 'Surah 77')
})
test('a line that finishes a Surah is centred; others are spread out', () => {
  const items = buildPageItems([
    { line: 1, words: [w('112:3', 1), w('112:4', 1), w('112:4', 2, 'end')] },
    { line: 2, words: [w('2:5', 1), w('2:5', 2, 'end')] },
    { line: 3, words: [w('2:6', 1)] },
  ], byId).filter((i) => i.kind === 'line')
  assert.deepEqual(items.map((i) => i.center), [true, false, false])
})
test('without chapter data nothing is centred by guesswork', () => {
  assert.deepEqual(buildPageItems([{ line: 1, words: [w('112:4', 1, 'end')] }]).map((i) => i.center), [false])
})
test('Surahs on a page, in order and without repeats', () => assert.deepEqual(surahsOnPage([{ surah: 2 }, { surah: 2 }, { surah: 3 }]), [2, 3]))
test('only the first drawn word of each verse is the keyboard stop, even for a verse continued from the previous page', () => {
  const items = buildPageItems([{ line: 1, words: [w('2:5', 3), w('2:5', 4, 'end'), w('2:6', 1)] }, { line: 2, words: [w('2:6', 2)] }], byId)
  const f = firstWordFlags(items)
  assert.deepEqual([f.get('1:0'), f.get('1:1'), f.get('1:2'), f.get('2:0')], [true, false, true, false])
})

test('itemsFromRows keeps the printed order, including a heading that ends the page', async () => {
  const { itemsFromRows } = await import('./mushaf.js')
  const items = itemsFromRows([{ kind: 'line', line: 1, words: [{ verseKey: '4:1', position: 1, type: 'word', text: 'x' }], center: false }, { kind: 'surah', surah: 4 }], (id) => ({ nameArabic: 'سورة النساء', nameSimple: 'An-Nisa' }))
  assert.deepEqual(items.map((i) => i.kind), ['line', 'surah'])
  assert.equal(items[1].nameSimple, 'An-Nisa')
})
