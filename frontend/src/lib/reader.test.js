import test from 'node:test'
import assert from 'node:assert/strict'
import { createOrder } from './reader.js'

const counts = [7, 286, 200] // a shortened list is enough to test the arithmetic
const o = createOrder(counts.map((c, i) => ({ id: i + 1, versesCount: c })))

test('verses are numbered in Mushaf order and numbers map back to the same verse', () => {
  assert.equal(o.total, 493)
  assert.equal(o.indexOf(1, 1), 1); assert.equal(o.indexOf(2, 1), 8); assert.equal(o.indexOf(3, 200), 493)
  for (let i = 1; i <= o.total; i++) { const [s, v] = o.keyAt(i).split(':').map(Number); assert.equal(o.indexOf(s, v), i) }
})
test('stepping crosses Surah boundaries and stops at both ends', () => {
  assert.equal(o.step('1:7', 1), '2:1'); assert.equal(o.step('2:1', -1), '1:7')
  assert.equal(o.step('1:1', -1), null); assert.equal(o.step('3:200', 1), null)
})
test('references are validated, never guessed', () => {
  assert.equal(o.parse('2:286').key, '2:286')
  for (const bad of ['2:287', '0:1', '4:1', 'x', '', null, '2', '2:0']) assert.equal(o.parse(bad), null, String(bad))
  assert.ok(o.compare('2:5', '1:7') > 0)
})
