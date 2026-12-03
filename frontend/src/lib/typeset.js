// Lays one Mushaf page out in lines. Pure, so it can be tested without a browser.
//
// WHAT IS EXACT AND WHAT IS NOT: which verses are on the page comes from the bundled Madinah Mushaf mapping and is exact. The
// printed line breaks are NOT in that data, so the words are spread over the standard number of lines (15, or 8 on page 1) by
// minimising how uneven the lines are. The words, their order and the verse markers are never changed. A line that finishes
// a Surah may be shorter (it is centred when drawn), as in print.

export const LINES_PER_PAGE = 15
export const LINES_ON_PAGE_ONE = 8

const BASE_LETTER = /[ء-يٮ-ۓۺ-ۿٱ]/g
const MARK = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g

// A rough width for a word, in "letters". Only the proportions matter: the page is scaled to fit afterwards.
export function wordWidth(text) {
  const letters = (text.match(BASE_LETTER) || []).length
  const marks = (text.match(MARK) || []).length
  const tatweel = (text.match(/ـ/g) || []).length
  return Math.max(1, letters + tatweel * 0.5 + marks * 0.08) + 0.4
}
const MARKER_WIDTH = 1.8 // the verse-end marker

// Splits `n` lines among segments in proportion to their weight; every segment gets at least one line and no more than it has words.
export function shareLines(weights, caps, n) {
  const k = weights.length
  const out = weights.map(() => 1)
  let left = n - k
  const total = weights.reduce((a, b) => a + b, 0)
  while (left > 0) {
    let best = -1
    let bestGap = -Infinity
    for (let i = 0; i < k; i++) {
      if (out[i] >= caps[i]) continue
      const gap = (weights[i] / total) * n - out[i]
      if (gap > bestGap) { bestGap = gap; best = i }
    }
    if (best < 0) break // every segment is as long as it can be
    out[best]++
    left--
  }
  return out
}

// Split a run of widths into exactly `n` lines, each at least one word, with lines as even as possible.
// `raggedLast`: the last line may be shorter than the rest (it ends a Surah) and is only penalised for being too long.
export function breakLines(widths, n, raggedLast) {
  const m = widths.length
  n = Math.min(n, m)
  const pre = [0]
  for (const w of widths) pre.push(pre[pre.length - 1] + w)
  const ideal = pre[m] / n
  const width = (i, j) => pre[j] - pre[i]
  const INF = Infinity
  const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF))
  const from = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  cost[0][0] = 0
  for (let k = 1; k <= n; k++) {
    for (let j = k; j <= m; j++) {
      for (let i = k - 1; i < j; i++) {
        if (cost[k - 1][i] === INF) continue
        const w = width(i, j)
        const slack = raggedLast && k === n ? Math.max(0, w - ideal) : ideal - w
        const c = cost[k - 1][i] + slack * slack
        if (c < cost[k][j]) { cost[k][j] = c; from[k][j] = i }
      }
    }
  }
  const cuts = []
  let j = m
  for (let k = n; k >= 1; k--) { const i = from[k][j]; cuts.unshift([i, j]); j = i }
  return cuts
}

// verses: [{ verseKey, surah, verse, text }] in order (one page). byId(surah) -> { versesCount } (to know where a Surah ends).
export function typesetPage(page, verses, byId = () => null) {
  // 1. the words, with a marker after each verse
  const words = []
  for (const v of verses) {
    v.text.split(' ').filter(Boolean).forEach((t, i) => words.push({ verseKey: v.verseKey, position: i + 1, type: 'word', text: t, w: wordWidth(t), surah: v.surah, verse: v.verse }))
    words.push({ verseKey: v.verseKey, position: 0, type: 'end', text: '', w: MARKER_WIDTH, surah: v.surah, verse: v.verse })
  }
  // 2. segments: a new one starts at verse 1 of every Surah (that is where a heading goes)
  const segments = []
  for (const w of words) {
    const starts = w.type === 'word' && w.position === 1 && w.verse === 1
    if (starts || segments.length === 0) segments.push({ surahStart: starts ? w.surah : null, words: [] })
    segments[segments.length - 1].words.push(w)
  }
  // 3. lines left for text once headings (and a Bismillah line, except Al-Fatihah and At-Tawbah) are taken out
  const headers = segments.reduce((a, s) => a + (s.surahStart ? 1 + (s.surahStart === 1 || s.surahStart === 9 ? 0 : 1) : 0), 0)
  const total = page === 1 ? LINES_ON_PAGE_ONE : LINES_PER_PAGE
  const textLines = Math.max(segments.length, total - headers)
  const weights = segments.map((s) => s.words.reduce((a, w) => a + w.w, 0))
  const shares = shareLines(weights, segments.map((s) => s.words.length), textLines)
  // 4. break each segment into its lines
  const lines = []
  segments.forEach((seg, si) => {
    const last = seg.words[seg.words.length - 1]
    const endsSurah = last.type === 'end' && Boolean(byId(last.surah)) && last.verse === byId(last.surah).versesCount
    const cuts = breakLines(seg.words.map((w) => w.w), shares[si], endsSurah)
    cuts.forEach(([i, j], li) => {
      const line = { line: lines.length + 1, words: seg.words.slice(i, j).map(({ verseKey, position, type, text }) => ({ verseKey, position, type, text })) }
      if (li === 0 && seg.surahStart) line.surahStart = seg.surahStart
      lines.push(line)
    })
  })
  return lines
}
