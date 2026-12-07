import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { logMel } from '../services/tajweed/features.js'
import { ctcBestPath, loadVocab } from '../services/tajweed/ctc.js'
import { align, judgeVerse } from '../services/tajweed/compare.js'
import { loadTajweedModel } from '../services/tajweed/session.js'

const fx = (n) => fileURLToPath(new URL(`./fixtures/tajweed/${n}`, import.meta.url))
const gold = JSON.parse(readFileSync(fx('golden.json'), 'utf8'))
const refs = JSON.parse(readFileSync(fileURLToPath(new URL('../data/tajweed/references.json', import.meta.url)), 'utf8'))

test('log-mel matches faster-whisper (golden values made by the Python original)', () => {
  for (const g of Object.values(gold)) {
    const { data, frames } = logMel(Float32Array.from(g.audio), { forceEven: true })
    assert.equal(frames, g.frames - (g.frames % 2))
    let worst = 0
    g.rows.forEach((m, k) => { for (let f = 0; f < frames; f++) worst = Math.max(worst, Math.abs(data[m * frames + f] - g.mel_even[k][f])) })
    assert.ok(worst < 1e-3, `max abs difference ${worst}`)
  }
})

test('CTC best path: collapses repeats, drops blanks, keeps times and probabilities', () => {
  const V = 4, vocab = ['a', 'b', 'c']
  const rows = [[0, 1], [1, 1], [0, 0], [1, 2], [2, 2], [0, 3]] // frame best index: 1,1,0,1,2,... -> "a","a"(after blank),"b"
  const lp = new Float32Array(rows.length * V).fill(-9)
  const best = [1, 1, 0, 1, 2, 0]
  best.forEach((b, f) => { lp[f * V + b] = -0.1 })
  const r = ctcBestPath(lp, best.length, vocab)
  assert.equal(r.text, 'aab')
  assert.deepEqual(r.symbols.map((s) => Math.round(s.t * 1000)), [0, 60, 80])
  assert.ok(r.symbols.every((s) => Math.abs(s.p - Math.exp(-0.1)) < 1e-6))
  assert.throws(() => ctcBestPath(lp, 5, vocab), /expected/)
})

test('loadVocab reads the real config.json key (phonemes) in several layouts and refuses unknown ones loudly', () => {
  const s = Array.from({ length: 42 }, (_, i) => String.fromCharCode(0x621 + i))
  assert.deepEqual(loadVocab({ phonemes: s }), { symbols: s, blank: 0 })
  assert.deepEqual(loadVocab({ phonemes: s.join('') }), { symbols: s, blank: 0 })
  assert.equal(loadVocab({ phonemes: ['<b>', ...s], blank: 0 }).symbols.length, 42)
  assert.deepEqual(loadVocab({ phonemes: [...s, '<b>'], blank: 42 }).symbols, s)
  assert.deepEqual(loadVocab({ phonemes: Object.fromEntries(s.map((c, i) => [c, i + 1])), blank: 0 }).symbols.length, 42)
  assert.throws(() => loadVocab({ foo: 1 }), /Could not find the symbols/)
  assert.throws(() => loadVocab({ phonemes: ['a'] }), /expected 42/)
  const lp = new Float32Array(2 * 43).fill(-9); lp[42] = -0.1; lp[43 + 0] = -0.1 // blank at the LAST index (42), then symbol 0
  assert.equal(ctcBestPath(lp, 2, s, { blank: 42 }).text, s[0])
})

test('bundled references: 6236 verses, word starts line up, symbols are the 41 known ones', () => {
  const keys = Object.keys(refs)
  assert.equal(keys.length, 6236)
  for (const k of keys) { const r = refs[k]; assert.equal(r.w.length, r.t.split(' ').length, k); assert.ok(r.w.every((v, i) => v >= 0 && v <= r.p.length && (i === 0 || v >= r.w[i - 1])), k) }
  assert.equal(new Set(keys.flatMap((k) => [...refs[k].p])).size, 41)
})

test('comparison: perfect recitation is ok; a dropped letter and a skipped word are attributed to the right words', () => {
  const r = refs['1:2'] // ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ
  assert.equal(judgeVerse(r, r.p).words.every((w) => w.status === 'ok'), true)
  assert.equal(judgeVerse(r, r.p).per, 0)
  const words = r.t.split(' ')
  const cut = (i) => r.p.slice(0, r.w[i]) + r.p.slice(r.w[i + 1] ?? r.p.length) // drop word i entirely
  const skipped = judgeVerse(r, cut(1))
  assert.equal(skipped.words[1].status, 'omitted')
  // KNOWN LIMIT: the library's character-to-phoneme mapping is approximate at word edges, so a neighbour can pick up one phoneme.
  assert.ok(skipped.words.slice(2).every((w) => w.status === 'ok'), JSON.stringify(skipped.words.map((w) => w.status)))
  assert.ok(skipped.words[0].problems.length <= 1, 'at most one boundary phoneme is blamed on the previous word')
  const i0 = r.w[2]; const swapped = r.p.slice(0, i0) + (r.p[i0] === 'ر' ? 'ل' : 'ر') + r.p.slice(i0 + 1)
  const wrong = judgeVerse(r, swapped)
  assert.equal(wrong.words[2].status, 'wrong')
  assert.equal(wrong.words[2].problems[0].kind, 'different')
  assert.equal(words.length, wrong.words.length)
})

test('ONNX session plumbing (fixture model that recognises nothing): tensors, dtypes, shapes and decoding work in onnxruntime-node', async () => {
  const m = await loadTajweedModel({ modelPath: fx('plumbing.onnx'), configPath: fx('plumbing-config.json') })
  const audio = Float32Array.from(gold.b.audio)
  const out = await m.hear(audio)
  assert.equal(out.melFrames % 2, 0)
  assert.equal(out.outFrames, out.melFrames / 2)
  assert.ok(typeof out.text === 'string')
  await assert.rejects(m.hear(new Float32Array(16000 * 31)), /30 seconds/)
})
