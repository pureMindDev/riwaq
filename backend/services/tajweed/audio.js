// Any recording (webm/ogg/mp3/m4a/wav...) -> mono Float32 at 16 kHz, in memory only (nothing is written to disk).
// 16 kHz mono PCM WAV is read directly; everything else goes through ffmpeg (system `ffmpeg`, FFMPEG_PATH, or the ffmpeg-static package).
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'

export function parseWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null
  let pos = 12, fmt = null
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4), size = buf.readUInt32LE(pos + 4), body = pos + 8
    if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(body), ch: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) }
    if (id === 'data') {
      if (!fmt || fmt.rate !== 16000 || fmt.ch !== 1 || fmt.tag !== 1 || fmt.bits !== 16) return null // anything else: let ffmpeg convert it
      const n = Math.floor(Math.min(size, buf.length - body) / 2)
      const out = new Float32Array(n)
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(body + 2 * i) / 32768
      return out
    }
    pos = body + size + (size % 2)
  }
  return null
}

export function ffmpegPath() {
  // a failed or partial ffmpeg-static download leaves a tiny file; the size check below ignores it
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  try { const p = createRequire(import.meta.url)('ffmpeg-static'); if (p && existsSync(p) && statSync(p).size > 1e6) return p } catch { /* not installed */ }
  return 'ffmpeg' // a system ffmpeg on PATH
}

export function decodeAudio(buf, { timeoutMs = 30000 } = {}) {
  const wav = parseWav(buf)
  if (wav) return Promise.resolve(wav)
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), ['-nostdin', '-loglevel', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] })
    const chunks = []; let done = false
    const finish = (err, val) => { if (!done) { done = true; clearTimeout(t); err ? reject(err) : resolve(val) } }
    const t = setTimeout(() => { p.kill('SIGKILL'); finish(new Error('decode timed out')) }, timeoutMs)
    p.stdout.on('data', (c) => chunks.push(c))
    p.on('error', (e) => finish(new Error(e.code === 'ENOENT' ? 'ffmpeg is not installed on the server' : e.message)))
    p.stdin.on('error', () => {})
    p.on('close', (code) => {
      const out = Buffer.concat(chunks)
      if (code !== 0 || out.length < 4) return finish(new Error('could not decode audio'))
      const copy = new Uint8Array(out.length - (out.length % 4)); copy.set(out.subarray(0, copy.length))
      finish(null, new Float32Array(copy.buffer))
    })
    p.stdin.end(buf)
  })
}

export const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return a.length ? Math.sqrt(s / a.length) : 0 }

/** Cut audio into pieces of at most `maxSec` seconds, at the quietest moment in the last part of each piece (a pause), so words are not split. */
export function splitAtPauses(audio, { maxSec = 28, minSec = 14, frameSec = 0.02 } = {}) {
  const sr = 16000, max = maxSec * sr, hop = Math.round(frameSec * sr)
  const parts = []
  let start = 0
  while (audio.length - start > max) {
    let bestAt = start + max, best = Infinity
    for (let at = start + minSec * sr; at <= start + max - hop; at += hop) {
      const e = rms(audio.subarray(at, at + hop))
      if (e < best) { best = e; bestAt = at + Math.floor(hop / 2) }
    }
    parts.push(audio.subarray(start, bestAt)); start = bestAt
  }
  parts.push(audio.subarray(start))
  return parts
}
