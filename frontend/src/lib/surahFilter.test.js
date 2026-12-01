import test from 'node:test'
import assert from 'node:assert/strict'
import { filterSurahs, describeRanges, passageLink, parseBounded } from './surahFilter.js'

const ch = [
  { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', translatedName: 'The Opener', versesCount: 7, revelationPlace: 'makkah' },
  { id: 2, nameSimple: 'Al-Baqarah', nameArabic: 'البقرة', translatedName: 'The Cow', versesCount: 286, revelationPlace: 'madinah' },
  { id: 3, nameSimple: 'Ali Imran', nameArabic: 'آل عمران', translatedName: 'Family of Imran', versesCount: 200, revelationPlace: 'madinah' },
  { id: 112, nameSimple: 'Al-Ikhlas', nameArabic: 'الإخلاص', translatedName: 'Sincerity', versesCount: 4, revelationPlace: 'makkah' },
  { id: 50, nameSimple: 'Qaf', nameArabic: 'ق', translatedName: 'The Letter Qaf', versesCount: 45, revelationPlace: null },
]
const ids = (l) => l.map((c) => c.id)

test('no filters returns everything in Mushaf order', () => assert.deepEqual(ids(filterSurahs(ch)), [1, 2, 3, 112, 50]))
test('search by name, translation, Arabic name and number', () => {
  assert.deepEqual(ids(filterSurahs(ch, { q: 'baq' })), [2])
  assert.deepEqual(ids(filterSurahs(ch, { q: 'opener' })), [1])
  assert.deepEqual(ids(filterSurahs(ch, { q: 'الإخلاص' })), [112])
  assert.deepEqual(ids(filterSurahs(ch, { q: '3' })), [3])
  assert.deepEqual(ids(filterSurahs(ch, { q: 'zzz' })), [])
})
test('place filter keeps only matching surahs, and drops ones with no place recorded', () => {
  assert.deepEqual(ids(filterSurahs(ch, { place: 'madinah' })), [2, 3])
  assert.deepEqual(ids(filterSurahs(ch, { place: 'makkah' })), [1, 112])
})
test('length filter and sorting', () => {
  assert.deepEqual(ids(filterSurahs(ch, { length: 'short' })), [1, 112])
  assert.deepEqual(ids(filterSurahs(ch, { length: 'medium' })), [50])
  assert.deepEqual(ids(filterSurahs(ch, { length: 'long' })), [2, 3])
  assert.deepEqual(ids(filterSurahs(ch, { sort: 'short' })), [112, 1, 50, 3, 2])
  assert.deepEqual(ids(filterSurahs(ch, { sort: 'long' })), [2, 3, 50, 1, 112])
  assert.deepEqual(ids(filterSurahs(ch, { place: 'madinah', sort: 'short' })), [3, 2])
})
test('ranges become named passages; whole surahs link without verse numbers', () => {
  const byId = (id) => ch.find((c) => c.id === id)
  const rows = describeRanges([{ surah: 1, from: 1, to: 7 }, { surah: 2, from: 1, to: 141 }, { surah: 999, from: 1, to: 2 }], byId)
  assert.deepEqual(rows.map((r) => [r.name, r.whole]), [['Al-Fatihah', true], ['Al-Baqarah', false], ['Surah 999', false]])
  assert.equal(passageLink(rows[0]), '/listen/1')
  assert.equal(passageLink(rows[1]), '/listen/2?from=1&to=141')
})
test('bounded numbers', () => {
  assert.equal(parseBounded('604', 1, 604), 604)
  assert.equal(parseBounded(' 12 ', 1, 604), 12)
  for (const bad of ['0', '605', '', 'abc', '1.5', '-3']) assert.equal(parseBounded(bad, 1, 604), null, bad)
})
