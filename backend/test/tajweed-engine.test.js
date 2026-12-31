// The in-process AI checker: audio decoding, pause splitting, passage judging and the letter check, with a stand-in for the model's
// output (these tests prove OUR code; they say nothing about how well the real model hears learners).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { startStack, dbSkip } from './helpers.js'
import { createLocalEngine } from '../services/tajweed/engine.js'
import { decodeAudio, parseWav, splitAtPauses } from '../services/tajweed/audio.js'
import { judgePassage } from '../services/tajweed/compare.js'
import { loadConfig } from '../config/index.js'

const refs = JSON.parse(readFileSync(fileURLToPath(new URL('../data/tajweed/references.json', import.meta.url)), 'utf8'))
const fx = (n) => fileURLToPath(new URL(`./fixtures/tajweed/${n}`, import.meta.url))
const tone = (sec, amp = 0.3) => Float32Array.from({ length: Math.round(16000 * sec) }, (_, i) => amp * Math.sin(i * 0.07))
const wav = (f32) => { const b = Buffer.alloc(44 + f32.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + f32.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(f32.length * 2, 40); f32.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), 44 + 2 * i)); return b }
const cfg = (o = {}) => ({ localEngine: { enabled: true, modelPath: 'x', configPath: 'y', threads: 1, ...o } })
// a stand-in model that "hears" whatever script it is given
const engineHearing = (text) => createLocalEngine({ config: cfg(), model: { hear: async () => ({ text }) }, decode: async () => tone(3), refs })
const verses = (s, a, b) => Array.from({ length: b - a + 1 }, (_, k) => ({ aya: a + k, ...refs[`${s}:${a + k}`] }))

test('audio: 16 kHz WAV is read directly; other formats go through ffmpeg; garbage is refused', async () => {
  const src = tone(0.5)
  const back = parseWav(wav(src))
  assert.equal(back.length, src.length)
  assert.ok(Math.abs(back[1000] - src[1000]) < 1e-3)
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=1', '-ar', '44100', '-f', 'ogg', '-'], { maxBuffer: 1 << 24 })
  if (ff.status === 0) { const d = await decodeAudio(ff.stdout); assert.ok(Math.abs(d.length - 16000) < 800, `decoded ${d.length} samples`) }
  await assert.rejects(decodeAudio(Buffer.from('this is not audio')), /decode|ffmpeg/)
})

test('audio: long recordings are cut at a pause, not mid-word', () => {
  const a = new Float32Array(16000 * 45).fill(0.3)
  a.fill(0, 16000 * 21, 16000 * 21.4) // a pause at 21 s
  const parts = splitAtPauses(a)
  assert.equal(parts.length, 2)
  assert.ok(parts.every((p) => p.length <= 16000 * 28))
  assert.ok(Math.abs(parts[0].length / 16000 - 21.2) < 0.3, `cut at ${parts[0].length / 16000}`)
})

test('judging: a perfect recitation is all ok', () => {
  const v = verses(1, 1, 7), j = judgePassage(v, v.map((x) => x.p).join(''))
  assert.equal(j.reliable, true)
  assert.ok(j.words.every((w) => w.status === 'ok' && !w.problems.length), JSON.stringify(j.words.filter((w) => w.status !== 'ok')))
})

test('judging: a swapped letter is wrong; a skipped word is omitted; stopping early is not_reached; silence and other text are unreliable', () => {
  const v = verses(112, 1, 4), ref = v.map((x) => x.p).join('')
  const wrongAt = ref.indexOf('ح'), swapped = ref.slice(0, wrongAt) + 'ج' + ref.slice(wrongAt + 1)
  const j1 = judgePassage(v, swapped)
  assert.equal(j1.words.filter((w) => w.status === 'wrong').length, 1)
  const cut = v[0].p.slice(0, v[0].w[1]) + v[0].p.slice(v[0].w[2] ?? v[0].p.length)
  const j2 = judgePassage(v, cut + v.slice(1).map((x) => x.p).join(''))
  assert.ok(['omitted', 'wrong'].includes(j2.words[1].status), j2.words[1].status)
  const j3 = judgePassage(v, v[0].p + v[1].p)
  assert.deepEqual(j3.words.map((w) => w.status).slice(-2), ['not_reached', 'not_reached'])
  assert.ok(j3.words.slice(0, 2).every((w) => w.status !== 'not_reached'))
  assert.deepEqual([judgePassage(v, '').reliable, judgePassage(v, '').reason], [false, 'no_speech'])
  assert.equal(judgePassage(v, 'بببببببب').reason, 'too_little_match')
})

test('judging: a tajweed-sign difference is advice and does not block; an extra short vowel at a verse end is tolerated', () => {
  const v = verses(1, 1, 3), ref = v.map((x) => x.p).join('')
  const sign = [...ref].findIndex((c) => 'ںڇ۾'.includes(c))
  if (sign >= 0) {
    const j = judgePassage(v, ref.slice(0, sign) + ref.slice(sign + 1))
    assert.ok(j.words.every((w) => w.status === 'ok'), 'dropping a tajweed sign must not fail the word')
    assert.ok(j.words.some((w) => w.advice.length))
  }
  const end = v[0].p.length
  assert.ok(judgePassage(v, ref.slice(0, end) + 'َ' + ref.slice(end)).words.every((w) => w.status === 'ok'))
})

test('engine.checkPassage returns the shape the app uses and refuses bad input', async () => {
  const v = verses(112, 1, 4), e = engineHearing(v.map((x) => x.p).join(''))
  const r = await e.checkPassage(112, 1, 4, Buffer.from('x'))
  assert.equal(r.reliable, true)
  assert.ok(r.words.every((w) => Number.isInteger(w.aya) && typeof w.text === 'string' && ['ok', 'wrong', 'omitted', 'not_reached'].includes(w.status)))
  await assert.rejects(e.checkPassage(112, 4, 1, Buffer.from('x')), (x) => x.status === 400)
  await assert.rejects(e.checkPassage(112, 1, 9, Buffer.from('x')), (x) => x.status === 400)
  await assert.rejects(e.checkPassage(1, 1, 99, Buffer.from('x')), (x) => x.status === 400)
  const silent = createLocalEngine({ config: cfg(), model: { hear: async () => ({ text: 'x' }) }, decode: async () => new Float32Array(16000), refs })
  assert.equal((await silent.checkPassage(112, 1, 1, Buffer.from('x'))).reason, 'no_speech')
  const bad = createLocalEngine({ config: cfg(), model: { hear: async () => ({ text: '' }) }, decode: async () => { throw new Error('x') }, refs })
  await assert.rejects(bad.checkPassage(112, 1, 1, Buffer.from('x')), (x) => x.status === 400)
})

test('engine.check (letters): match, miss, none', async () => {
  assert.equal((await engineHearing('بَ').check('ba', Buffer.from('x'))).result, 'match')
  const miss = await engineHearing('تَ').check('ba', Buffer.from('x'))
  assert.deepEqual([miss.result, miss.heard, miss.expected], ['miss', 'ت', 'ب'])
  assert.equal((await engineHearing('َ').check('ba', Buffer.from('x'))).result, 'none')
  await assert.rejects(engineHearing('').check('nope', Buffer.from('x')), (x) => x.status === 404)
})

test('availability: off without model files, on with them, off when switched off', () => {
  assert.equal(loadConfig({ NODE_ENV: 'test' }).localEngine.enabled, true)
  assert.equal(createLocalEngine({ config: cfg() }).available, false)
  assert.equal(createLocalEngine({ config: cfg({ modelPath: fx('plumbing.onnx'), configPath: fx('plumbing-config.json') }) }).available, true)
  assert.equal(createLocalEngine({ config: cfg({ enabled: false, modelPath: fx('plumbing.onnx'), configPath: fx('plumbing-config.json') }) }).available, false)
})

test('app: with model files and no engine address the AI checks show as available; an engine address still wins', { skip: dbSkip }, async () => {
  const env = { TAJWEED_MODEL_PATH: fx('plumbing.onnx'), TAJWEED_CONFIG_PATH: fx('plumbing-config.json'), LETTER_ENGINE_HEALTH_TTL_MS: '0' }
  const s = await startStack({ env })
  try {
    const st = (await s.call('GET', '/api/status')).body
    assert.equal(st.letterCheck.available, true)
    assert.equal(st.recitation.mode, 'ai')
    const { token } = await s.register()
    // the stand-in ONNX file recognises nothing, so only the route and the answer's shape are checked here
    const r = await s.call('POST', '/api/letters/check?letter=ba', { token, raw: wav(tone(1)), headers: { 'Content-Type': 'audio/wav' } })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    assert.ok(['match', 'miss', 'none'].includes(r.body.result) && r.body.experimental === true)
    assert.equal((await s.call('POST', '/api/letters/check?letter=ba', { token, raw: Buffer.from('garbage'), headers: { 'Content-Type': 'audio/webm' } })).status, 400)
  } finally { await s.close() }
  const none = await startStack({ env: { TAJWEED_MODEL_PATH: '/nope', TAJWEED_CONFIG_PATH: '/nope' } })
  try { assert.equal((await none.call('GET', '/api/status')).body.letterCheck.available, false) } finally { await none.close() }
})

test('passage: speech before or after the passage (basmalah, the next verse) is not blamed on a word', () => {
  const v = verses(112, 1, 2), ref = v.map((x) => x.p).join('')
  const other = verses(1, 1, 1)[0].p // a basmalah-like stretch of other sounds
  const clean = judgePassage(v, ref)
  assert.ok(clean.words.every((w) => w.status === 'ok'))
  for (const heard of [other + ref, ref + other, other + ref + other]) {
    const j = judgePassage(v, heard)
    assert.equal(j.reliable, true)
    assert.ok(j.words.every((w) => w.status === 'ok' && w.problems.length === 0), `blamed: ${JSON.stringify(j.words.filter((w) => w.problems.length))}`)
    assert.ok(j.extraSpeech >= 3)
  }
})

test('passage: a real slip inside the passage is still caught, and a one-sound extra at the very start is not ignored', () => {
  const v = verses(112, 1, 2), ref = v.map((x) => x.p).join('')
  const slipped = ref.slice(0, 6) + 'ب' + ref.slice(7)
  const j = judgePassage(v, slipped)
  assert.ok(j.words.some((w) => w.status === 'wrong'))
  const one = judgePassage(v, 'ء' + ref)
  assert.ok(one.words.some((w) => w.problems.length), 'a single extra sound at the start is judged, not hidden')
})
