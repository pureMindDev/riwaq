// Proof-of-concept evaluation. Usage (on your computer, real model + real recordings):
//   node scripts/tajweed/poc.mjs <recordings-dir> [--model ai-models/model-int8.onnx] [--config ai-models/config.json] [--threads 1] [--no-even] [--tail-pad 0]
// <recordings-dir>/labels.json : [{ "file":"a.wav", "surah":1, "ayah":2, "teacher":"correct" | "incorrect",
//                                   "wrongWords":[1], "omittedWords":[] }]   (word indexes start at 0; see docs/TAJWEED_POC.md)
// Audio: any format ffmpeg reads (converted to 16 kHz mono) or 16 kHz 16-bit PCM WAV.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTajweedModel } from '../../services/tajweed/session.js'
import { judgeVerse } from '../../services/tajweed/compare.js'

const args = process.argv.slice(2)
const dir = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'))
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d }
if (!dir) { console.error('usage: node scripts/tajweed/poc.mjs <recordings-dir> [options]'); process.exit(2) }
const features = { forceEven: !args.includes('--no-even'), tailPad: Number(opt('tail-pad', 160)) }
const refs = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/tajweed/references.json', import.meta.url)), 'utf8'))
const labels = JSON.parse(readFileSync(join(dir, 'labels.json'), 'utf8'))

function readAudio(path) {
  let raw
  try { raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1 << 28 }) }
  catch (e) { console.error(e.code === 'ENOENT' ? '\nffmpeg is not installed. On Windows run:  winget install ffmpeg   then close and reopen Git Bash and try again.' : `\nffmpeg could not read ${path}: ${e.message}`); process.exit(2) }
  const i16 = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 2))
  return Float32Array.from(i16, (v) => v / 32768)
}
const model = await loadTajweedModel({ modelPath: opt('model', 'ai-models/model-int8.onnx'), configPath: opt('config', 'ai-models/config.json'), threads: Number(opt('threads', 1)) })
await model.hear(new Float32Array(16000 * 2)) // warm-up (first run allocates)
const rows = []; let peakRss = 0
const cpu0 = process.cpuUsage(), wall0 = performance.now()
for (const l of labels) {
  const audio = readAudio(join(dir, l.file))
  const t0 = performance.now(), c0 = process.cpuUsage()
  const heard = await model.hear(audio, { features })
  const ms = performance.now() - t0, cpuMs = (process.cpuUsage(c0).user + process.cpuUsage(c0).system) / 1000
  peakRss = Math.max(peakRss, process.memoryUsage().rss)
  const ref = refs[`${l.surah}:${l.ayah}`]
  if (!ref) throw new Error(`no reference for ${l.surah}:${l.ayah}`)
  const j = judgeVerse(ref, heard.text)
  rows.push({ file: l.file, seconds: audio.length / 16000, ms, cpuMs, per: j.per, heard: heard.text, expected: ref.p, teacher: l, model: { wrong: j.words.filter((w) => w.status === 'wrong').map((w) => w.index), omitted: j.words.filter((w) => w.status === 'omitted').map((w) => w.index) } })
}
const wall = performance.now() - wall0, cpu = process.cpuUsage(cpu0)
// ---- speed / resources
const audioSec = rows.reduce((a, r) => a + r.seconds, 0)
const sorted = rows.map((r) => r.ms).sort((a, b) => a - b)
const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
console.log(`\nSPEED  files=${rows.length} audio=${audioSec.toFixed(1)}s  latency p50=${q(0.5).toFixed(0)}ms p95=${q(0.95).toFixed(0)}ms max=${sorted.at(-1).toFixed(0)}ms  real-time factor=${(wall / 1000 / audioSec).toFixed(3)} (below 1 = faster than real time)`)
console.log(`CPU    ${((cpu.user + cpu.system) / 1000).toFixed(0)} ms CPU over ${wall.toFixed(0)} ms wall  (${(((cpu.user + cpu.system) / 1000 / wall) * 100).toFixed(0)}% of one core)   PEAK RSS ${(peakRss / 1048576).toFixed(0)} MB`)
// ---- accuracy against the teacher
const flagged = (r) => r.model.wrong.length + r.model.omitted.length > 0
const tBad = (r) => r.teacher.teacher === 'incorrect'
const cm = { tp: 0, fp: 0, fn: 0, tn: 0 }
let wTp = 0, wFp = 0, wFn = 0, wCorrectWords = 0, wFalse = 0
for (const r of rows) {
  const f = flagged(r), t = tBad(r)
  cm[f && t ? 'tp' : f && !t ? 'fp' : !f && t ? 'fn' : 'tn']++
  const words = refs[`${r.teacher.surah}:${r.teacher.ayah}`].t.split(' ').length
  const tw = new Set([...(r.teacher.wrongWords ?? []), ...(r.teacher.omittedWords ?? [])]), mw = new Set([...r.model.wrong, ...r.model.omitted])
  for (const i of mw) tw.has(i) ? wTp++ : wFp++
  for (const i of tw) if (!mw.has(i)) wFn++
  wCorrectWords += words - tw.size
  for (const i of mw) if (!tw.has(i)) wFalse++
}
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : 'n/a')
console.log(`\nVERSE LEVEL (teacher incorrect = positive)  TP=${cm.tp} FP=${cm.fp} FN=${cm.fn} TN=${cm.tn}`)
console.log(`  catches teacher-marked mistakes (recall): ${pct(cm.tp, cm.tp + cm.fn)}   false alarms on teacher-correct verses: ${pct(cm.fp, cm.fp + cm.tn)}`)
console.log(`WORD LEVEL  caught=${wTp} missed=${wFn} wrongly accused=${wFp}   recall=${pct(wTp, wTp + wFn)} precision=${pct(wTp, wTp + wFp)}   false-accusation rate on teacher-correct words: ${pct(wFalse, wCorrectWords)}`)
const perOk = rows.filter((r) => !tBad(r)).map((r) => r.per), perBad = rows.filter(tBad).map((r) => r.per)
const mean = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : 'n/a')
console.log(`PHONEME ERROR RATE vs reference  teacher-correct recitations: mean ${mean(perOk)}   teacher-incorrect: mean ${mean(perBad)}`)
const out = join(dir, 'poc-results.json'); writeFileSync(out, JSON.stringify(rows, null, 1)); console.log(`\nper-file results (heard vs expected phonemes) saved to ${out}`)
