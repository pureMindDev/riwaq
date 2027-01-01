import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { recitationController } from '../controllers/recitationController.js'
import { errorHandler } from '../middleware/errorHandler.js'

const start = async (practise, available = true) => {
  const rc = recitationController({ recitation: { practise }, engine: { available } })
  const app = express()
  app.use((req, _res, next) => { req.user = { id: req.get('x-user') || 'u1' }; next() })
  app.post('/live', express.raw({ type: 'audio/*', limit: '10mb' }), rc.live)
  app.use(errorHandler)
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)) })
  const post = (body, user = 'u1', q = 'surah=1&from=1&to=3') => fetch(`http://localhost:${server.address().port}/live?${q}`, { method: 'POST', headers: { 'content-type': 'audio/webm', 'x-user': user }, body })
  return { post, close: () => server.close() }
}

test('live: returns the practice result for the range', async () => {
  const { post, close } = await start(async (s, f, t) => ({ result: { mode: 'ai', s, f, t } }))
  try {
    const r = await post(Buffer.from('abc'))
    assert.equal(r.status, 200)
    assert.deepEqual((await r.json()).result, { mode: 'ai', s: 1, f: 1, t: 3 })
  } finally { close() }
})
test('live: only one check at a time per learner; a second learner is not blocked; the slot is freed afterwards', async () => {
  let release; const gate = new Promise((r) => { release = r })
  const { post, close } = await start(async () => { await gate; return { result: { mode: 'ai' } } })
  try {
    const first = post(Buffer.from('a'))
    await new Promise((r) => setTimeout(r, 100))
    const second = await post(Buffer.from('b'))
    assert.equal(second.status, 429); assert.equal((await second.json()).error.code, 'BUSY')
    const other = post(Buffer.from('c'), 'u2')
    release()
    assert.equal((await first).status, 200); assert.equal((await other).status, 200)
    assert.equal((await post(Buffer.from('d'))).status, 200)
  } finally { close() }
})
test('live: too-long audio, empty body, bad range, no engine', async () => {
  let { post, close } = await start(async () => ({}))
  try {
    assert.equal((await post(Buffer.alloc(2_600_000))).status, 413)
    assert.equal((await post(Buffer.alloc(0))).status, 400)
    assert.equal((await post(Buffer.from('x'), 'u1', 'surah=999&from=1&to=2')).status, 400)
  } finally { close() }
  ;({ post, close } = await start(async () => ({}), false))
  try { assert.equal((await post(Buffer.from('x'))).status, 501) } finally { close() }
})
