import test from 'node:test'
import assert from 'node:assert/strict'
import { nextStep, delayFor, repeatLabel, delayLabel, REPEAT_CHOICES } from './audioPlan.js'

const base = { key: '2:2', nextKey: '2:3', range: null, verseDone: 1, passDone: 0, repeatAyah: 0, repeatRange: 0, stopAfterRange: false, autoAdvance: true }

test('with no repeats a verse is followed by the next verse', () => {
  assert.deepEqual(nextStep(base), { type: 'advance', key: '2:3' })
  assert.deepEqual(nextStep({ ...base, nextKey: null }), { type: 'stop' }, 'end of the Qur’an')
  assert.deepEqual(nextStep({ ...base, autoAdvance: false }), { type: 'stop' })
})

test('repeat verse: "3 more times" means four plays in all', () => {
  const plays = []
  for (let done = 1; done <= 6; done++) plays.push(nextStep({ ...base, verseDone: done, repeatAyah: 3 }).type)
  assert.deepEqual(plays, ['replay', 'replay', 'replay', 'advance', 'advance', 'advance'])
  assert.equal(nextStep({ ...base, verseDone: 1000, repeatAyah: Infinity }).type, 'replay')
})

test('a range: play through, then stop or carry on after it', () => {
  const range = { from: '2:1', to: '2:3' }
  assert.deepEqual(nextStep({ ...base, key: '2:2', range }), { type: 'advance', key: '2:3' }, 'inside the range')
  const end = { ...base, key: '2:3', nextKey: '2:4', range }
  assert.deepEqual(nextStep({ ...end, stopAfterRange: true }), { type: 'stop' })
  assert.deepEqual(nextStep({ ...end, stopAfterRange: false }), { type: 'advance', key: '2:4', leaveRange: true })
  assert.deepEqual(nextStep({ ...end, stopAfterRange: false, nextKey: null }), { type: 'stop' })
})

test('repeat the range: each pass starts again at the first verse; the count of extra passes is respected', () => {
  const range = { from: '2:1', to: '2:3' }
  const end = { ...base, key: '2:3', nextKey: '2:4', range, repeatRange: 3, stopAfterRange: true }
  const out = [0, 1, 2, 3, 4].map((passDone) => nextStep({ ...end, passDone }).type)
  assert.deepEqual(out, ['loop', 'loop', 'loop', 'stop', 'stop'])
  assert.deepEqual(nextStep({ ...end, passDone: 0 }), { type: 'loop', key: '2:1' })
  assert.equal(nextStep({ ...end, repeatRange: Infinity, passDone: 500 }).type, 'loop')
})

test('repeating a verse inside a range happens before moving on, and before the range repeats', () => {
  const range = { from: '2:1', to: '2:3' }
  assert.equal(nextStep({ ...base, key: '2:3', range, verseDone: 1, repeatAyah: 1, repeatRange: 1 }).type, 'replay')
  assert.equal(nextStep({ ...base, key: '2:3', range, verseDone: 2, repeatAyah: 1, repeatRange: 1 }).type, 'loop')
})

test('a single-verse range repeats that verse', () => {
  const range = { from: '2:5', to: '2:5' }
  assert.deepEqual(nextStep({ ...base, key: '2:5', range, repeatRange: 1, stopAfterRange: true }), { type: 'loop', key: '2:5' })
})

test('delays: fixed times, none, or as long as the verse (repeat after me)', () => {
  assert.equal(delayFor(0, 5), 0); assert.equal(delayFor(2000, 5), 2000)
  assert.equal(delayFor('verse', 4.26), 4260); assert.equal(delayFor('verse', NaN), 0); assert.equal(delayFor('verse', 0), 0)
  assert.equal(delayFor(undefined, 5), 0); assert.equal(delayFor(-5, 5), 0)
})

test('labels say exactly what they do', () => {
  assert.deepEqual(REPEAT_CHOICES.map(repeatLabel), ['None', '1 more time', '3 more times', '5 more times', '11 more times', '19 more times', 'Until I stop'])
  assert.equal(delayLabel(0), 'None'); assert.equal(delayLabel(1000), '1 second'); assert.equal(delayLabel(3000), '3 seconds'); assert.equal(delayLabel('verse'), 'As long as the verse')
})
