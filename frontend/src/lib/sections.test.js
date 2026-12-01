import test from 'node:test'
import assert from 'node:assert/strict'
import { sectionsOf, availableKinds, sectionFor, verseRange } from './sections.js'

const v = (n, page, juz, hizb) => ({ verseNumber: n, page, juz, hizb, rub: undefined })
const verses = [v(1, 2, 1, 1), v(2, 2, 1, 1), v(3, 3, 1, 1), v(4, 3, 2, 2), v(5, 4, 2, 2)]

test('verses are grouped into runs by page, juz and hizb', () => {
  assert.deepEqual(sectionsOf(verses, 'page').map((s) => [s.label, s.from, s.to]), [['Page 2', 1, 2], ['Page 3', 3, 4], ['Page 4', 5, 5]])
  assert.deepEqual(sectionsOf(verses, 'juz').map((s) => [s.label, s.from, s.to]), [['Juz 1', 1, 3], ['Juz 2', 4, 5]])
  assert.deepEqual(sectionsOf(verses, 'hizb').map((s) => s.id), [1, 2])
})
test('a kind the data does not have for every verse is never offered', () => {
  assert.deepEqual(sectionsOf(verses, 'rub'), [])
  assert.deepEqual(availableKinds(verses).map((k) => k.key), ['page', 'juz', 'hizb'])
  assert.deepEqual(sectionsOf([v(1, 2, 1, 1), { verseNumber: 2, page: undefined, juz: 1 }], 'page'), [])
})
test('a Surah that sits inside one page or juz does not offer that choice', () => {
  const short = [v(1, 604, 30, 60), v(2, 604, 30, 60), v(3, 604, 30, 60)]
  assert.deepEqual(availableKinds(short), [])
})
test('unordered input is sorted; unknown kinds and empty input give nothing', () => {
  assert.deepEqual(sectionsOf([verses[3], verses[0], verses[1]], 'juz').map((s) => [s.from, s.to]), [[1, 2], [4, 4]])
  assert.deepEqual(sectionsOf(verses, 'nope'), [])
  assert.deepEqual(sectionsOf([], 'page'), [])
})
test('finding the section a verse is in, and describing its range', () => {
  const s = sectionsOf(verses, 'page')
  assert.equal(sectionFor(s, 4).id, 3)
  assert.equal(sectionFor(s, 99).id, 2) // outside: falls back to the first
  assert.equal(verseRange(s[0]), 'verses 1 to 2')
  assert.equal(verseRange(s[2]), 'verse 5')
})
