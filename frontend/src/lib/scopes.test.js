import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createOrder } from './reader.js'
import { createScopes, inRange, SCOPE_KEYS } from './scopes.js'
import { QUICK_LINKS } from './quickLinks.js'

// The real bundled data (the same file the server sends), so these are checked against the Qur'an's real section starts.
const dataFile = new URL('../../../backend/services/mushafData.js', import.meta.url)
const real = existsSync(dataFile) ? (await import(dataFile.href)).createMushafData().index() : null
const t = real ? test : test.skip
const make = () => { const order = createOrder(real.surahs); return { order, s: createScopes(real, order) } }

t('Surah, Juz, Hizb and Ruku sections run from where they begin to the verse before the next one begins', () => {
  const { s } = make()
  assert.deepEqual(s.count('surah'), 114)
  assert.equal(s.count('juz'), 30); assert.equal(s.count('hizb'), 60); assert.equal(s.count('ruku'), 556); assert.equal(s.count('page'), 604)
  assert.deepEqual([s.range('surah', 2).from, s.range('surah', 2).to], ['2:1', '2:286'])
  assert.deepEqual([s.range('juz', 1).from, s.range('juz', 1).to], ['1:1', '2:141'])
  assert.equal(s.range('juz', 2).from, '2:142')
  assert.deepEqual([s.range('juz', 30).from, s.range('juz', 30).to], ['78:1', '114:6'])
  assert.deepEqual([s.range('ruku', 1).from, s.range('ruku', 1).to], ['1:1', '1:7'])
  assert.deepEqual([s.range('ruku', 3).from, s.range('ruku', 3).to.split(':')[0]], ['2:8', '2'])
  assert.equal(s.range('ruku', 556).to, '114:6')
  assert.equal(s.range('hizb', 60).to, '114:6')
})

t('the sections tile the Qur’an: no verse is in two sections and none is missing', () => {
  const { s, order } = make()
  for (const kind of ['surah', 'juz', 'hizb', 'ruku']) {
    let next = 1
    for (let id = 1; id <= s.count(kind); id++) {
      const r = s.range(kind, id)
      assert.equal(order.indexOf(...r.from.split(':').map(Number)), next, `${kind} ${id} starts where the one before ended`)
      next = order.indexOf(...r.to.split(':').map(Number)) + 1
    }
    assert.equal(next, order.total + 1, `${kind} ends at the last verse`)
  }
})

t('which section a verse is in', () => {
  const { s } = make()
  assert.equal(s.unitOf('juz', '2:141'), 1); assert.equal(s.unitOf('juz', '2:142'), 2)
  assert.equal(s.unitOf('surah', '36:5'), 36)
  assert.equal(s.unitOf('ruku', '2:7'), 2); assert.equal(s.unitOf('ruku', '2:8'), 3)
  assert.equal(s.unitOf('hizb', '1:1'), 1); assert.equal(s.unitOf('hizb', '114:6'), 60)
  assert.equal(s.unitOf('page', '2:5', 2), 2)
  assert.equal(s.unitOf('juz', 'bad'), null)
})

t('neighbours, labels, a page, and a verse inside or outside a section', () => {
  const { s, order } = make()
  assert.equal(s.neighbour('juz', 30, 1), null); assert.equal(s.neighbour('juz', 1, -1), null); assert.equal(s.neighbour('juz', 5, 1), 6)
  assert.equal(s.label('ruku', 18), 'Ruku’ 18'); assert.equal(s.label('juz', 3), 'Juz 3')
  assert.deepEqual(s.range('page', 22), { kind: 'page', id: 22, from: null, to: null, startPage: 22 })
  assert.equal(s.range('page', 605), null); assert.equal(s.range('juz', 0), null)
  const j = s.range('juz', 1)
  assert.ok(inRange(order, j, '2:141')); assert.ok(!inRange(order, j, '2:142')); assert.ok(inRange(order, s.range('page', 3), '2:50'))
  assert.deepEqual(SCOPE_KEYS, ['surah', 'page', 'juz', 'hizb', 'ruku'])
})

test('without Ruku data (older server) that way of reading is simply not offered', () => {
  const surahs = [{ id: 1, versesCount: 3, startPage: 1 }, { id: 2, versesCount: 4, startPage: 1 }]
  const order = createOrder(surahs)
  const s = createScopes({ pages: 604, surahs, juzs: [{ juz: 1, surah: 1, verse: 1, startPage: 1 }], hizbs: [{ hizb: 1, surah: 1, verse: 1, startPage: 1 }] }, order)
  assert.equal(s.available('ruku'), false); assert.equal(s.available('juz'), true); assert.equal(s.available('page'), true)
  assert.equal(s.range('ruku', 1), null)
})

t('quick links are real verses', () => {
  const sizes = Object.fromEntries(real.surahs.map((x) => [x.id, x.versesCount]))
  for (const q of QUICK_LINKS) { const [a, b] = q.key.split(':').map(Number); assert.ok(b >= 1 && b <= sizes[a], q.label) }
})
