// Pure helpers for the Listen & Practise filters, so they can be tested without a browser.

export const PLACES = [
  { value: 'all', label: 'Makkah and Madinah' },
  { value: 'makkah', label: 'Makki (Makkah)' },
  { value: 'madinah', label: 'Madani (Madinah)' },
]
export const SORTS = [
  { value: 'mushaf', label: 'Mushaf order' },
  { value: 'short', label: 'Shortest first' },
  { value: 'long', label: 'Longest first' },
]
export const LENGTHS = [
  { value: 'all', label: 'Any length' },
  { value: 'short', label: 'Short (up to 20 verses)' },
  { value: 'medium', label: 'Medium (21 to 100)' },
  { value: 'long', label: 'Long (over 100)' },
]
const inLength = (n, length) => length === 'all' || (length === 'short' ? n <= 20 : length === 'medium' ? n > 20 && n <= 100 : n > 100)

// Surahs matching the search words (name, Arabic name, translation, or number), place, length; then sorted.
export function filterSurahs(chapters, { q = '', place = 'all', length = 'all', sort = 'mushaf' } = {}) {
  const term = q.trim().toLowerCase()
  const out = chapters.filter((c) => {
    if (place !== 'all' && c.revelationPlace !== place) return false
    if (!inLength(c.versesCount, length)) return false
    if (!term) return true
    return (
      String(c.id) === term ||
      c.nameSimple?.toLowerCase().includes(term) ||
      c.translatedName?.toLowerCase().includes(term) ||
      (c.nameArabic || '').includes(q.trim())
    )
  })
  if (sort === 'short') out.sort((a, b) => a.versesCount - b.versesCount || a.id - b.id)
  if (sort === 'long') out.sort((a, b) => b.versesCount - a.versesCount || a.id - b.id)
  return out
}

// "Al-Baqarah 1 to 141" style rows for a list of { surah, from, to } ranges. Unknown surahs are skipped, never invented.
export function describeRanges(ranges, byId) {
  return (ranges || []).map((r) => {
    const c = byId(r.surah)
    return { ...r, name: c?.nameSimple || `Surah ${r.surah}`, whole: Boolean(c) && r.from === 1 && r.to === c.versesCount }
  })
}

// The link for a passage: the whole Surah, or just verses from to to.
export function passageLink({ surah, from, to, whole }) {
  return whole ? `/listen/${surah}` : `/listen/${surah}?from=${from}&to=${to}`
}

// A whole number between lo and hi, or null.
export function parseBounded(value, lo, hi) {
  if (!/^\d{1,4}$/.test(String(value).trim())) return null
  const n = Number(value)
  return n >= lo && n <= hi ? n : null
}
