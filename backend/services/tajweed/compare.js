// Align the heard phonetic script with the expected one for a verse and attribute differences to words.
// This is OUR comparison, written for the proof of concept; it is NOT the authors' rule engine (imam.py), which could not be read.
// It judges phoneme differences only (missing / extra / different symbol). It does not name tajweed rules.
// freeEnds: sounds the reader says BEFORE the first expected sound or AFTER the last one (basmalah, a-'udhu, a few extra words)
// cost nothing and come back as op 'spare', so they are not blamed on a word.
export function align(ref, heard, { freeEnds = false } = {}) {
  const n = ref.length, m = heard.length
  const d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = 0; i <= n; i++) d[i][0] = i
  for (let j = 0; j <= m; j++) d[0][j] = freeEnds ? 0 : j
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (ref[i - 1] === heard[j - 1] ? 0 : 1))
  const ops = []
  let m2 = m
  if (freeEnds) { // trailing extra sounds are free too: start the trace-back at the cheapest column of the last row
    let best = m
    for (let j = m; j >= 0; j--) if (d[n][j] < d[n][best]) best = j
    for (let j = m; j > best; j--) ops.push({ op: 'spare', i: n, expected: '', heard: heard[j - 1] })
    m2 = best
  }
  // Several alignments often cost the same. For the END of the passage choose the one where the reader is taken to have STOPPED
  // as early as the cost allows, so a learner who stops early does not get the tail of what they said matched to the last words.
  let end = n
  for (let k = 0; k <= n; k++) if (d[k][m2] + (n - k) === d[n][m2]) { end = k; break }
  for (let k = n; k > end; k--) ops.push({ op: 'missing', i: k - 1, expected: ref[k - 1], heard: '' })
  let i = end, j = m2
  while (i > 0 || j > 0) {
    if (freeEnds && i === 0) { ops.push({ op: 'spare', i: 0, expected: '', heard: heard[j - 1] }); j--; continue }
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (ref[i - 1] === heard[j - 1] ? 0 : 1)) { ops.push({ op: ref[i - 1] === heard[j - 1] ? 'ok' : 'different', i: i - 1, expected: ref[i - 1], heard: heard[j - 1] }); i--; j-- }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.push({ op: 'missing', i: i - 1, expected: ref[i - 1], heard: '' }); i-- }
    else { ops.push({ op: 'extra', i: i, expected: '', heard: heard[j - 1] }); j-- }
  }
  return { distance: d[n][m2], ops: ops.reverse() }
}

/** @param ref {p, w, t} reference record. @returns per word: ok | wrong | omitted, with the phoneme problems found. */
export function judgeVerse(ref, heardText) {
  const words = ref.t.split(' ')
  const { distance, ops } = align(ref.p, heardText)
  const bounds = [...ref.w, ref.p.length]
  const wordOf = (i) => { let w = 0; while (w + 1 < words.length && i >= bounds[w + 1]) w++; return w }
  const recs = words.map((text, index) => ({ index, text, status: 'ok', problems: [] }))
  for (const o of ops) if (o.op !== 'ok') recs[wordOf(Math.min(o.i, ref.p.length - 1))].problems.push({ kind: o.op, expected: o.expected, heard: o.heard })
  recs.forEach((r, k) => {
    const units = Math.max(1, bounds[k + 1] - bounds[k])
    const missing = r.problems.filter((p) => p.kind === 'missing').length
    if (r.problems.length) r.status = missing >= Math.ceil(units * 0.6) && missing === r.problems.length ? 'omitted' : 'wrong'
  })
  return { per: ref.p.length ? distance / ref.p.length : 0, distance, words: recs }
}

// ---------------------------------------------------------------------------------------------------------------------
// Passage judging in the shape the app already uses (same fields as engine/recite.py: words[{aya,text,status,problems,advice}]).
// Policy, copied from engine/recite.py: a wrong/extra/missing LETTER or VOWEL makes a word "wrong" and blocks; differences in
// tajweed symbols (madd length, ghunnah, qalqalah, ikhfa'...) are ADVICE and do not block. Trailing omitted words are "not_reached".
// Each verse is phonetised as if the reader stops at its end; a reader who joins verses may differ at verse ends. Tolerated: an extra
// short vowel right after a verse's last sound.
const VOWELS = new Set(['َ', 'ُ', 'ِ'])
const MADD = { rule: 'Madd', message: 'Madd: hold this vowel for the right number of counts.' }
const TAJWEED = {
  'ڇ': { rule: 'Qalqalah', message: 'Qalqalah: let the letter bounce.' },
  'ں': { rule: 'Ghunnah', message: 'Ghunnah / ikhfā’: the nasal sound on the nūn.' },
  '۾': { rule: 'Ikhfā’ of the mīm', message: 'Ikhfā’ of the mīm: the nasal sound.' },
  'ٲ': { rule: 'Tasheel', message: 'Hamza with tasheel (a softened hamza).' },
  'ا': MADD, 'ۦ': MADD, 'ۥ': MADD, 'ـ': MADD,
}
const isTajweedSym = (c) => c in TAJWEED || 'ؙ۪ۜ'.includes(c)

/** @param verses [{aya, p, w, t}] consecutive verse references. @returns {words, reliable, reason, similarity} */
export function judgePassage(verses, heardText, { tajweedBlocks = false, minSimilarity = 0.4 } = {}) {
  const words = [], starts = [], verseEnd = new Set()
  let ref = ''
  for (const v of verses) {
    v.t.split(' ').forEach((text, k) => { words.push({ aya: v.aya, text }); starts.push(ref.length + v.w[k]) })
    ref += v.p; verseEnd.add(ref.length)
  }
  const recs = words.map((w, index) => ({ index, aya: w.aya, text: w.text, status: 'ok', problems: [], advice: [] }))
  const out = { words: recs, reliable: true, reason: null, similarity: 0 }
  const heard = (heardText || '').replace(/ /g, '')
  if (!heard) return { ...out, reliable: false, reason: 'no_speech' }
  const { ops } = align(ref, heard, { freeEnds: true })
  // Sounds before the passage or after it (a basmalah, a-'udhu, the next verse) are not mistakes in the passage. A run of fewer than
  // MIN_SPARE is more likely a slip inside the first or last word, so it is judged like any other extra sound.
  const MIN_SPARE = 3
  const lead = ops.filter((o, k) => o.op === 'spare' && o.i === 0 && ops.slice(0, k).every((x) => x.op === 'spare')).length
  const trail = ops.filter((o) => o.op === 'spare' && o.i >= ref.length).length
  let spare = 0
  for (const o of ops) {
    if (o.op !== 'spare') continue
    const keep = o.i === 0 ? lead >= MIN_SPARE : trail >= MIN_SPARE
    if (keep) spare++; else o.op = 'extra'
  }
  out.extraSpeech = spare
  const same = ops.filter((o) => o.op === 'ok').length
  out.similarity = Math.round((2 * same / (ref.length + heard.length - spare)) * 1000) / 1000
  if (out.similarity < minSimilarity) return { ...out, reliable: false, reason: 'too_little_match' }
  const bounds = [...starts, ref.length]
  const wordAt = (i) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= i) lo = m; else hi = m - 1 } return lo }
  const missing = new Array(words.length).fill(0), notOnlyMissing = new Array(words.length).fill(false)
  for (const o of ops) {
    if (o.op === 'ok' || o.op === 'spare') continue
    const i = o.op === 'extra' ? o.i : o.i
    if (o.op === 'extra' && VOWELS.has(o.heard) && (verseEnd.has(o.i) || o.i >= ref.length)) continue // verses joined: vowel after the last sound
    let w = o.op === 'extra' ? wordAt(Math.max(0, Math.min(ref.length - 1, starts.includes(i) && i > 0 ? i - 1 : i))) : wordAt(Math.min(i, ref.length - 1))
    const sym = o.op === 'extra' ? o.heard : o.expected
    const r = recs[w]
    if (o.op === 'missing') missing[w]++ // every missing sound counts toward 'the whole word was skipped'
    if (isTajweedSym(sym) && (o.op !== 'different' || isTajweedSym(o.heard))) {
      const t = TAJWEED[sym] || { rule: null, message: 'Tajweed: this sound differs from the expected one here.' }
      const msg = t.message
      const item = { rule: t.rule, message: msg }
      if (tajweedBlocks) r.problems.push({ kind: 'tajweed', span: sym, expected: o.expected, heard: o.heard }); else if (!r.advice.some((a) => a.message === msg)) r.advice.push(item)
      continue
    }
    const kind = VOWELS.has(sym) || VOWELS.has(o.expected) || VOWELS.has(o.heard) ? 'vowel' : { missing: 'missing', extra: 'extra', different: 'different' }[o.op]
    if (o.op !== 'missing') notOnlyMissing[w] = true
    r.problems.push({ kind, span: sym, expected: o.expected, heard: o.heard })
  }
  recs.forEach((r, k) => {
    if (!r.problems.length) return
    r.status = 'wrong'
    const units = Math.max(1, bounds[k + 1] - bounds[k])
    if (missing[k] >= Math.max(1, Math.round(units * 0.6)) && !notOnlyMissing[k]) r.status = 'omitted'
  })
  for (let k = recs.length - 1; k >= 0 && recs[k].status === 'omitted'; k--) recs[k].status = 'not_reached'
  return out
}
