import test from 'node:test'
import assert from 'node:assert/strict'
import { peekView, peekNext, peekAll, peekStats, describePeeks, wordCount } from './peek.js'

const T = 'ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ'
test('peekView shows the first k words only and knows when the verse is complete', () => {
  assert.equal(wordCount(T), 5)
  assert.deepEqual(peekView(T, 0), { shown: '', done: false, left: 5, total: 5 })
  assert.equal(peekView(T, 2).shown, 'ٱللَّهُ لَآ')
  assert.equal(peekView(T, 99).done, true)
  assert.equal(peekView('', 3).done, false)
})
test('peekNext reveals one word at a time and stops at the end; it never changes the old object', () => {
  const a = {}, b = peekNext(a, '2:255', T), c = peekNext(b, '2:255', T)
  assert.deepEqual(a, {}); assert.equal(b['2:255'], 1); assert.equal(c['2:255'], 2)
  let p = {}; for (let i = 0; i < 20; i++) p = peekNext(p, 'k', T)
  assert.equal(p.k, 5)
})
test('peekAll reveals the whole verse; stats and wording', () => {
  let p = peekNext({}, '1:1', 'a b c')
  p = peekAll(p, '1:1', 'a b c'); p = peekAll(p, '1:2', 'd e')
  assert.deepEqual(peekStats(p), { words: 5, verses: 2 })
  assert.equal(describePeeks({ words: 0, verses: 0 }), 'You have not peeked.')
  assert.equal(describePeeks({ words: 1, verses: 1 }), 'You peeked at 1 word in 1 verse.')
  assert.equal(describePeeks({ words: 5, verses: 2 }), 'You peeked at 5 words in 2 verses.')
})
