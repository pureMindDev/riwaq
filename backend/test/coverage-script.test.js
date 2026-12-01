import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startStack } from './helpers.js'
import { runCoverage } from '../scripts/check-quran-coverage.js'

let s
before(async () => { s = await startStack({ db: false }) })
after(() => s.close())

test('coverage script reports what the provider serves and what it does not, without crashing', async () => {
  const lines = []
  const out = await runCoverage({ quran: s.services.quran, reciterId: 901, log: (l) => lines.push(l) })
  assert.equal(out.chapters, lines.length)
  assert.equal(out.textOk + out.textMissing.length, out.chapters)
  assert.ok(out.rows.every((r) => r.id && r.text && r.audio))
  const none = await runCoverage({ quran: s.services.quran, log: () => {} })
  assert.ok(none.rows.every((r) => r.audio === 'skipped'))
})

test('the whole-surah reciter catalogue is read in a clean shape and never matches Al-Minshawi Mu\'allim by accident', async () => {
  const { minshawiMuallimFrom } = await import('../utils/reciters.js')
  const list = await s.services.quran.listChapterReciters()
  assert.deepEqual(list[1], { id: 12, name: 'Mock Al-Minshawi', style: 'Murattal', personId: 6 })
  assert.equal(minshawiMuallimFrom(list).available, false) // Murattal is not the teacher-and-student recording
  assert.equal(minshawiMuallimFrom([{ id: 1, name: 'Mohamed Siddiq al-Minshawi', style: 'Kids repeat' }]).available, true)
})
