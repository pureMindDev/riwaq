import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { typesetPage, shareLines, breakLines, wordWidth, LINES_PER_PAGE } from './typeset.js'
import { buildPageItems } from './mushaf.js'

// The real bundled data (the same files the server uses), so these pages are real Qur'an pages.
const dir = new URL('../../../backend/data/mushaf/', import.meta.url)
const text = JSON.parse(readFileSync(new URL('uthmani.json', dir), 'utf8'))
const layout = JSON.parse(readFileSync(new URL('layout.json', dir), 'utf8'))
const byId = (id) => layout.surahs[id - 1]
const base = [0]; for (const v of text) base.push(base.at(-1) + v.length)
const idOf = (s, a) => base[s - 1] + a
const starts = layout.pages.map(([s, a]) => idOf(s, a))
const keyOf = (id) => { let s = 1; while (base[s] < id) s++; return [s, id - base[s - 1]] }
function pageVerses(n) {
  const first = starts[n - 1]; const last = n === 604 ? 6236 : starts[n] - 1; const out = []
  for (let id = first; id <= last; id++) { const [s, v] = keyOf(id); out.push({ verseKey: `${s}:${v}`, surah: s, verse: v, text: text[s - 1][v - 1] }) }
  return out
}
const flat = (lines) => lines.flatMap((l) => l.words)

test('every word and verse marker of every one of the 604 pages is kept, once, in order', () => {
  for (let n = 1; n <= 604; n++) {
    const verses = pageVerses(n)
    const expected = verses.flatMap((v) => [...v.text.split(' ').filter(Boolean).map((t, i) => `${v.verseKey}#${i + 1}=${t}`), `${v.verseKey}#end`])
    const got = flat(typesetPage(n, verses, byId)).map((w) => (w.type === 'end' ? `${w.verseKey}#end` : `${w.verseKey}#${w.position}=${w.text}`))
    assert.deepEqual(got, expected, `page ${n}`)
  }
})

test('a page is 15 lines counting Surah headings and Bismillah lines (8 on page 1)', () => {
  for (let n = 1; n <= 604; n++) {
    const lines = typesetPage(n, pageVerses(n), byId)
    const items = buildPageItems(lines, byId)
    const expected = n === 1 ? 8 : LINES_PER_PAGE
    assert.equal(items.length, expected, `page ${n} has ${items.length} lines`)
  }
})

test('a Surah heading goes exactly where verse 1 of a Surah begins', () => {
  for (let n = 1; n <= 604; n++) {
    const lines = typesetPage(n, pageVerses(n), byId)
    const heads = lines.filter((l) => l.surahStart).map((l) => l.surahStart)
    const expected = pageVerses(n).filter((v) => v.verse === 1).map((v) => v.surah)
    assert.deepEqual(heads, expected, `page ${n}`)
    for (const l of lines.filter((x) => x.surahStart)) assert.equal(l.words[0].verseKey, `${l.surahStart}:1`)
  }
})

test('lines are even: on an ordinary page no line is far longer or shorter than the others', () => {
  for (const n of [3, 42, 293, 440, 531, 562]) {
    const lines = typesetPage(n, pageVerses(n), byId)
    const w = lines.map((l) => l.words.reduce((a, x) => a + (x.type === 'end' ? 1.8 : wordWidth(x.text)), 0))
    const ratio = Math.max(...w) / Math.min(...w)
    assert.ok(ratio < 1.5, `page ${n}: longest/shortest = ${ratio.toFixed(2)}`)
  }
})

test('a line that finishes a Surah may be short, and the page still has the right number of lines', () => {
  const lines = typesetPage(49, pageVerses(49), byId) // Al-Baqarah ends on page 49
  assert.equal(lines.at(-1).words.at(-1).verseKey, '2:286')
  assert.equal(buildPageItems(lines, byId).at(-1).center, true)
})

test('small helpers', () => {
  assert.deepEqual(shareLines([10, 30], [5, 50], 8), [2, 6])
  assert.deepEqual(shareLines([10, 30], [1, 50], 8), [1, 7])
  assert.deepEqual(shareLines([5, 5, 5], [9, 9, 9], 3), [1, 1, 1])
  assert.deepEqual(breakLines([1, 1, 1, 1], 2, false), [[0, 2], [2, 4]])
  assert.equal(breakLines([5, 5, 5], 9, false).length, 3, 'never more lines than words')
  assert.ok(wordWidth('ٱلرَّحْمَـٰنِ') > wordWidth('مِن'))
})
