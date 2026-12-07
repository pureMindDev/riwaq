// 80-bin Whisper log-mel spectrogram, a line-by-line port of faster-whisper 1.2.1 `FeatureExtractor.__call__`
// (the model card says Tajweed v2 uses "faster-whisper's log-mel function", audio not padded to 30 s).
// Verified against the Python original in test/tajweed-features.test.js with golden values made by the original.
// OPEN QUESTION (cannot be settled without the authors' inference.py): whether they pass the default `padding=160`
// and how they make the frame count even. Both are options here and are checked by scripts/tajweed/poc.mjs.
const SR = 16000, N_FFT = 400, HOP = 160, N_MELS = 80, N_BINS = N_FFT / 2 + 1

function melFilters() {
  const fftfreqs = Float64Array.from({ length: N_BINS }, (_, i) => (i * SR) / N_FFT)
  const minMel = 0, maxMel = 45.245640471924965
  const mels = Float64Array.from({ length: N_MELS + 2 }, (_, i) => minMel + ((maxMel - minMel) * i) / (N_MELS + 1))
  const fSp = 200 / 3, minLogHz = 1000, minLogMel = minLogHz / fSp, logstep = Math.log(6.4) / 27
  const freqs = mels.map((m) => (m >= minLogMel ? minLogHz * Math.exp(logstep * (m - minLogMel)) : fSp * m))
  const filters = []
  for (let i = 0; i < N_MELS; i++) {
    const row = new Float64Array(N_BINS)
    const fdLo = freqs[i + 1] - freqs[i], fdHi = freqs[i + 2] - freqs[i + 1], enorm = 2 / (freqs[i + 2] - freqs[i])
    for (let k = 0; k < N_BINS; k++) {
      const lower = -(freqs[i] - fftfreqs[k]) / fdLo, upper = (freqs[i + 2] - fftfreqs[k]) / fdHi
      row[k] = Math.max(0, Math.min(lower, upper)) * enorm
    }
    filters.push(row)
  }
  return filters
}

// Periodic Hann window (np.hanning(n+1)[:-1]) and the DFT tables (400 is not a power of two; a direct real DFT is
// simple and exact; cost is ~0.1 ms per 10 ms frame in Node).
const WINDOW = Float64Array.from({ length: N_FFT }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT))
const COS = new Float64Array(N_BINS * N_FFT), SIN = new Float64Array(N_BINS * N_FFT)
for (let k = 0; k < N_BINS; k++) for (let n = 0; n < N_FFT; n++) { const a = (2 * Math.PI * k * n) / N_FFT; COS[k * N_FFT + n] = Math.cos(a); SIN[k * N_FFT + n] = Math.sin(a) }
let FILTERS = null

function reflectIndex(i, len) { // numpy "reflect" padding (edge not repeated)
  const period = 2 * (len - 1)
  let j = ((i % period) + period) % period
  return j < len ? j : period - j
}

/** @param {Float32Array} audio 16 kHz mono in [-1,1]. @returns {{data: Float32Array, frames: number}} data is [80][frames] row-major. */
export function logMel(audio, { tailPad = 160, forceEven = true } = {}) {
  FILTERS ??= melFilters()
  const len0 = audio.length + tailPad
  if (len0 < 2) throw new Error('audio too short')
  const x = new Float64Array(len0); x.set(audio) // zero tail padding
  const padded = new Float64Array(len0 + N_FFT)
  for (let i = 0; i < padded.length; i++) padded[i] = x[reflectIndex(i - N_FFT / 2, len0)]
  const nFrames = 1 + Math.floor((padded.length - N_FFT) / HOP)
  const used = nFrames - 1 // faster-whisper drops the last STFT frame
  const frames = forceEven && used % 2 ? used - 1 : used
  const mel = new Float64Array(N_MELS * frames)
  const buf = new Float64Array(N_FFT), power = new Float64Array(N_BINS)
  for (let f = 0; f < frames; f++) {
    for (let n = 0; n < N_FFT; n++) buf[n] = padded[f * HOP + n] * WINDOW[n]
    for (let k = 0; k < N_BINS; k++) {
      let re = 0, im = 0; const o = k * N_FFT
      for (let n = 0; n < N_FFT; n++) { re += buf[n] * COS[o + n]; im -= buf[n] * SIN[o + n] }
      power[k] = re * re + im * im
    }
    for (let m = 0; m < N_MELS; m++) {
      let s = 0; const row = FILTERS[m]
      for (let k = 0; k < N_BINS; k++) s += row[k] * power[k]
      mel[m * frames + f] = Math.log10(Math.max(s, 1e-10))
    }
  }
  let max = -Infinity
  for (const v of mel) if (v > max) max = v
  const out = new Float32Array(mel.length)
  for (let i = 0; i < mel.length; i++) out[i] = (Math.max(mel[i], max - 8) + 4) / 4
  return { data: out, frames }
}
export const FEATURE = { SR, N_FFT, HOP, N_MELS }
