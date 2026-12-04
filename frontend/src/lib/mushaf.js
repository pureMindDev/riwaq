// Pure helpers for the Mushaf page view (so they can be tested without a browser).

export const FONT_BASE = 'https://verses.quran.foundation/fonts/quran/hafs/v1/woff2' // documented QCF V1 page fonts, p001.woff2 ... p604.woff2
export const fontName = (page) => `QCFv1_p${String(page).padStart(3, '0')}`
export const fontUrl = (page) => `${FONT_BASE}/p${String(page).padStart(3, '0')}.woff2`
export const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'
export const FONT_CREDIT = 'Quran fonts provided by Quran Foundation'

const DIGITS = '٠١٢٣٤٥٦٧٨٩'
export const arabicNumber = (n) => String(n).replace(/\d/g, (d) => DIGITS[d])

// Turns the lines of a page into what is drawn, top to bottom. The provider has no lines for Surah headings or the Bismillah,
// so they are added where a Surah begins (verse 1 starts a line). Surah 1 has no separate Bismillah (it is its verse 1) and
// Surah 9 has none. A line that finishes a Surah is centred, as in the printed Mushaf; the others are spread to the full width.
export function buildPageItems(lines, byId = () => null) {
  const items = []
  for (const l of lines || []) {
    if (l.surahStart) {
      const c = byId(l.surahStart)
      items.push({ kind: 'surah', surah: l.surahStart, name: c?.nameArabic || `سورة ${l.surahStart}`, nameSimple: c?.nameSimple || `Surah ${l.surahStart}` })
      if (l.surahStart !== 1 && l.surahStart !== 9) items.push({ kind: 'bismillah' })
    }
    const last = l.words[l.words.length - 1]
    let endsSurah = false
    if (last && last.type === 'end') {
      const [s, v] = last.verseKey.split(':').map(Number)
      const count = byId(s)?.versesCount
      endsSurah = Boolean(count) && v === count
    }
    items.push({ kind: 'line', line: l.line, words: l.words, center: endsSurah })
  }
  return items
}

// The Surahs on a page in order, for the page heading.
export function surahsOnPage(verses) {
  return [...new Set((verses || []).map((v) => v.surah))]
}

// The verse a word belongs to and whether it is the first one drawn for that verse (that one is the keyboard stop).
export function firstWordFlags(items) {
  const seen = new Set()
  const flags = new Map()
  for (const it of items) {
    if (it.kind !== 'line') continue
    it.words.forEach((w, i) => {
      const key = `${it.line}:${i}`
      flags.set(key, !seen.has(w.verseKey))
      seen.add(w.verseKey)
    })
  }
  return flags
}

// The printed page as the server sends it (rows in print order) -> what is drawn. Headings and Bismillah lines sit exactly
// where the print puts them (a Surah heading can be the last row of the page before its first verse).
export function itemsFromRows(rows, byId = () => null) {
  return rows.map((r) => {
    if (r.kind === 'surah') { const c = byId(r.surah); return { kind: 'surah', surah: r.surah, name: c?.nameArabic || `سورة ${r.surah}`, nameSimple: c?.nameSimple || `Surah ${r.surah}` } }
    if (r.kind === 'bismillah') return { kind: 'bismillah' }
    return { kind: 'line', line: r.line, words: r.words, center: Boolean(r.center) }
  })
}
