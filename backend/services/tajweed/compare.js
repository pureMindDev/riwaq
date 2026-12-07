// Align the heard phonetic script with the expected one for a verse and attribute differences to words.
// This is OUR comparison, written for the proof of concept; it is NOT the authors' rule engine (imam.py), which could not be read.
// It judges phoneme differences only (missing / extra / different symbol). It does not name tajweed rules.
export function align(ref, heard) {
  const n = ref.length, m = heard.length
  const d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = 0; i <= n; i++) d[i][0] = i
  for (let j = 0; j <= m; j++) d[0][j] = j
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (ref[i - 1] === heard[j - 1] ? 0 : 1))
  const ops = []
  let i = n, j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (ref[i - 1] === heard[j - 1] ? 0 : 1)) { ops.push({ op: ref[i - 1] === heard[j - 1] ? 'ok' : 'different', i: i - 1, expected: ref[i - 1], heard: heard[j - 1] }); i--; j-- }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.push({ op: 'missing', i: i - 1, expected: ref[i - 1], heard: '' }); i-- }
    else { ops.push({ op: 'extra', i: i, expected: '', heard: heard[j - 1] }); j-- }
  }
  return { distance: d[n][m], ops: ops.reverse() }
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
