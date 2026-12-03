// Pure helpers for the reader: verse order across the whole Qur'an, and reading "2:255" style references. Testable without a browser.

// surahs: [{ id, versesCount }] for 1..114 in order.
export function createOrder(surahs) {
  const starts = []
  let total = 0
  for (const s of surahs) { starts[s.id] = total; total += s.versesCount }
  const valid = (s, v) => Number.isInteger(s) && Number.isInteger(v) && s >= 1 && s <= surahs.length && v >= 1 && v <= surahs[s - 1].versesCount
  const indexOf = (s, v) => (valid(s, v) ? starts[s] + v : null) // 1..6236
  const keyAt = (i) => {
    if (!Number.isInteger(i) || i < 1 || i > total) return null
    let lo = 1, hi = surahs.length
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] < i) lo = mid; else hi = mid - 1 }
    return `${lo}:${i - starts[lo]}`
  }
  const parse = (key) => {
    const m = /^(\d{1,3}):(\d{1,3})$/.exec(String(key ?? ''))
    if (!m) return null
    const s = Number(m[1]), v = Number(m[2])
    return valid(s, v) ? { surah: s, verse: v, key: `${s}:${v}` } : null
  }
  const step = (key, delta) => { const p = parse(key); return p ? keyAt(indexOf(p.surah, p.verse) + delta) : null }
  return { total, valid, indexOf, keyAt, parse, step, compare: (a, b) => indexOf(...a.split(':').map(Number)) - indexOf(...b.split(':').map(Number)) }
}
