import test from 'node:test'
import assert from 'node:assert/strict'
import { minshawiMuallimFrom, describeReciters, MINSHAWI_MUALLIM } from '../utils/reciters.js'

const catalogue = [
  { id: 1, name: 'AbdulBaset AbdulSamad', style: 'Murattal' },
  { id: 6, name: 'Mohamed Siddiq al-Minshawi', style: 'Murattal' },
  { id: 7, name: 'Mohamed Siddiq al-Minshawi', style: 'Mujawwad' },
  { id: 12, name: 'Mahmoud Khalil Al-Husary', style: 'Muallim' },
]

test('an ordinary Minshawi recitation is NOT presented as the Mu\'allim one', () => {
  const f = minshawiMuallimFrom(catalogue)
  assert.deepEqual([f.available, f.recitations], [false, []])
  assert.equal(f.name, MINSHAWI_MUALLIM.name)
})

test('a Minshawi recitation in the muallim / kids-repeat style is found', () => {
  for (const extra of [
    { id: 99, name: 'Mohamed Siddiq al-Minshawi (Kids repeat)', style: null },
    { id: 98, name: 'Mohamed Siddiq al-Minshawi', style: 'Muallim' },
    { id: 97, name: 'Muhammad Siddiq Al-Minshawy', style: 'teacher with children repeating' },
  ]) {
    const f = minshawiMuallimFrom([...catalogue, extra])
    assert.deepEqual([f.available, f.recitations], [true, [extra.id]], extra.name)
  }
})

test('describeReciters keeps every reciter, labels only the match, and is empty-safe', () => {
  const d = describeReciters([...catalogue, { id: 99, name: 'Mohamed Siddiq al-Minshawi (Kids repeat)', style: null }])
  assert.equal(d.reciters.length, 5)
  assert.deepEqual(d.reciters.filter((r) => r.kind === 'muallim').map((r) => r.id), [99])
  assert.ok(d.reciters.find((r) => r.id === 99).description.includes('student'))
  assert.deepEqual(d.reciters.find((r) => r.id === 12), catalogue[3]) // Husary's Muallim is untouched
  assert.equal(describeReciters([]).featured[0].available, false)
})
