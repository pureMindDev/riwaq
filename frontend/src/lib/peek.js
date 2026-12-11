// Verse peeking for Hifz and Muraja'ah: while the text is hidden, the learner may reveal a verse one word at a time.
// Pure helpers (no browser): the reader keeps `peeks`, a plain object { "2:255": wordsRevealed }.
const words = (text) => String(text ?? '').split(/\s+/).filter(Boolean)

export const wordCount = (text) => words(text).length

/** What to show for a hidden verse after `k` words have been revealed. */
export function peekView(text, k = 0) {
  const w = words(text), n = Math.max(0, Math.min(w.length, Math.floor(k) || 0))
  return { shown: w.slice(0, n).join(' '), done: n >= w.length && w.length > 0, left: w.length - n, total: w.length }
}

/** Reveal one more word of a verse (never past its length). Returns a new object. */
export function peekNext(peeks, key, text) {
  const total = wordCount(text), cur = peeks[key] || 0
  return cur >= total ? peeks : { ...peeks, [key]: cur + 1 }
}

/** Reveal the whole verse. */
export function peekAll(peeks, key, text) {
  const total = wordCount(text)
  return total && (peeks[key] || 0) < total ? { ...peeks, [key]: total } : peeks
}

/** { words, verses }: how many words were revealed in how many verses. */
export function peekStats(peeks) {
  let w = 0, v = 0
  for (const k of Object.values(peeks)) if (k > 0) { w += k; v += 1 }
  return { words: w, verses: v }
}

export function describePeeks({ words: w, verses: v }) {
  if (!w) return 'You have not peeked.'
  return `You peeked at ${w} ${w === 1 ? 'word' : 'words'} in ${v} ${v === 1 ? 'verse' : 'verses'}.`
}
