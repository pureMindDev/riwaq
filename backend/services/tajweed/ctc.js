// CTC best-path decoding of the model's `logprobs` [frames][43]: index 0 is the blank, 1..42 are phonetic symbols.
/** @returns {{ text: string, symbols: {ch: string, p: number, t: number}[] }} t = seconds (frame index * 20 ms). */
export function ctcBestPath(logprobs, frames, vocab, { frameSeconds = 0.02, blank = 0 } = {}) {
  const V = vocab.length + 1
  if (logprobs.length !== frames * V) throw new Error(`logprobs has ${logprobs.length} values, expected ${frames} x ${V}`)
  const symbols = []
  let prev = blank
  for (let f = 0; f < frames; f++) {
    let best = 0, bv = -Infinity
    for (let j = 0; j < V; j++) { const v = logprobs[f * V + j]; if (v > bv) { bv = v; best = j } }
    if (best !== blank && best !== prev) symbols.push({ ch: vocab[best < blank ? best : best - 1], p: Math.exp(bv), t: f * frameSeconds })
    prev = best
  }
  return { text: symbols.map((s) => s.ch).join(''), symbols }
}

/**
 * The symbol list lives in the model's config.json (real keys: phonemes, riwayat, blank, base, epoch, metrics).
 * Accepts the list as an array, a string of characters, an {index: symbol} or {symbol: index} object, with or without the
 * blank included. Returns the 42 symbols (blank removed) and the blank's index. Refuses loudly when it cannot tell.
 */
export function loadVocab(config) {
  const raw = config?.phonemes ?? config?.symbols ?? config?.vocab ?? config?.phoneme_symbols ?? config?.id2label ?? config?.idx2sym
  let arr = null
  if (typeof raw === 'string') arr = [...raw]
  else if (Array.isArray(raw)) arr = raw.map(String)
  else if (raw && typeof raw === 'object') {
    const e = Object.entries(raw)
    arr = e.every(([, v]) => typeof v === 'number') ? e.sort((x, y) => x[1] - y[1]).map(([k]) => k) : e.sort((x, y) => Number(x[0]) - Number(y[0])).map(([, v]) => String(v))
  }
  if (!arr) throw new Error(`Could not find the symbols in config.json (keys: ${Object.keys(config || {}).join(', ')}). Tell me its layout.`)
  const b = Number.isInteger(config?.blank) ? config.blank : 0
  if (arr.length === 43) return { symbols: arr.filter((_, i) => i !== b), blank: b }
  if (arr.length === 42) return { symbols: arr, blank: b }
  throw new Error(`config.json lists ${arr.length} symbols; expected 42 (or 43 with the blank). First entries: ${JSON.stringify(arr.slice(0, 5))}`)
}
