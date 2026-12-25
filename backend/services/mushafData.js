// The reader's own copy of the Qur'an text and the Madinah Mushaf layout, bundled with the app (data/mushaf/*.json).
// It needs no network, so a page can always be shown. Nothing is generated or filled in here: it only looks things up.
//
//   uthmani.json  - the Uthmani (Hafs) text of all 6,236 verses
//   layout.json   - the verse each of the 604 pages, 30 Juz and 240 Hizb quarters begins with, and the Surah names
//   lines.json    - where the printed Madinah Mushaf (1405H) breaks each page into lines, as counts of our own words
//
// Where the data came from and how it was checked: docs/READER.md.
import { readFileSync } from 'node:fs'
import { AppError } from '../utils/AppError.js'

const read = (name) => JSON.parse(readFileSync(new URL(`../data/mushaf/${name}`, import.meta.url), 'utf8'))
const readOptional = (name) => { try { return read(name) } catch { return null } }

export function createMushafData({ text = read('uthmani.json'), layout = read('layout.json'), lines = readOptional('lines.json'), ruku = readOptional('ruku.json') } = {}) {
  // Every verse has a number 1..6236 in Mushaf order (its "ayah id"); everything else is a range over those numbers.
  const base = [0]
  for (const v of text) base.push(base[base.length - 1] + v.length)
  const total = base[114]
  const idOf = (s, a) => base[s - 1] + a
  const keyOf = (id) => {
    let lo = 1
    let hi = 114
    while (lo < hi) { const mid = (lo + hi) >> 1; if (base[mid] >= id) hi = mid; else lo = mid + 1 }
    return [lo, id - base[lo - 1]]
  }
  const starts = (list) => list.map(([s, a]) => idOf(s, a))
  const pageStart = starts(layout.pages)
  const juzStart = starts(layout.juz)
  const rubStart = starts(layout.rub)
  const rukuStart = ruku ? starts(ruku) : null // the 556 Ruku' (optional: older data has none)
  // which entry of a sorted list of start ids a verse belongs to (1-based)
  const within = (list, id) => {
    let lo = 0
    let hi = list.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid] <= id) lo = mid; else hi = mid - 1 }
    return lo + 1
  }

  // Refuse to start on data that is not what we expect, rather than show a wrong page.
  const sorted = (l) => l.every((x, i) => i === 0 || x > l[i - 1])
  if (text.length !== 114 || total !== 6236) throw new Error(`reader data: expected 114 Surahs and 6236 verses, found ${text.length} and ${total}`)
  if (pageStart.length !== 604 || pageStart[0] !== 1 || !sorted(pageStart)) throw new Error('reader data: the 604 page starts are not valid')
  if (juzStart.length !== 30 || juzStart[0] !== 1 || !sorted(juzStart)) throw new Error('reader data: the 30 Juz starts are not valid')
  if (rubStart.length !== 240 || rubStart[0] !== 1 || !sorted(rubStart)) throw new Error('reader data: the 240 Hizb quarter starts are not valid')
  if (rukuStart && (rukuStart.length !== 556 || rukuStart[0] !== 1 || !sorted(rukuStart))) throw new Error("reader data: the 556 Ruku' starts are not valid")
  if (layout.surahs.length !== 114 || layout.surahs.some((s, i) => s.id !== i + 1 || s.versesCount !== text[i].length)) throw new Error('reader data: the Surah list does not match the text')

  // The printed lines are only used if they fit the text exactly: every page's counts must add up to the words and verse markers on it.
  const wordsOf = (t) => t.split(' ').filter(Boolean)
  const tokensOf = (n) => {
    const first = pageStart[n - 1]
    const last = n === 604 ? total : pageStart[n] - 1
    const toks = []
    for (let id = first; id <= last; id++) {
      const [surah, verse] = keyOf(id)
      wordsOf(text[surah - 1][verse - 1]).forEach((w, i) => toks.push({ verseKey: `${surah}:${verse}`, position: i + 1, type: 'word', text: w }))
      toks.push({ verseKey: `${surah}:${verse}`, position: 0, type: 'end', text: '', last: verse === text[surah - 1].length })
    }
    return toks
  }
  const rowsFor = (n) => {
    if (!lines) return null
    const toks = tokensOf(n)
    let at = 0
    let line = 0
    return lines.pages[n - 1].map((r) => {
      if (typeof r === 'number') {
        const words = toks.slice(at, at + r)
        at += r
        line += 1
        const end = words.at(-1)
        return { kind: 'line', line, words: words.map(({ verseKey, position, type, text: t }) => ({ verseKey, position, type, text: t })), center: end.type === 'end' && end.last }
      }
      return r === 'b' ? { kind: 'bismillah' } : { kind: 'surah', surah: Number(r.slice(1)) }
    })
  }
  if (lines) {
    if (!Array.isArray(lines.pages) || lines.pages.length !== 604) throw new Error('reader data: the printed lines do not cover 604 pages')
    for (let n = 1; n <= 604; n++) {
      const sum = lines.pages[n - 1].reduce((a, r) => a + (typeof r === 'number' ? r : 0), 0)
      if (sum !== tokensOf(n).length) throw new Error(`reader data: the printed lines of page ${n} do not match its text`)
    }
  }

  const info = (id) => {
    const [surah, verse] = keyOf(id)
    const quarter = within(rubStart, id)
    return { verseKey: `${surah}:${verse}`, surah, verse, juz: within(juzStart, id), hizb: Math.ceil(quarter / 4), quarter, page: within(pageStart, id), ...(rukuStart ? { ruku: within(rukuStart, id) } : {}) }
  }
  const bad = (m) => new AppError('VALIDATION_ERROR', m, 400)
  const layout_ruku = (list, startIds, pageOf) => list.map(([surah, verse], i) => ({ ruku: i + 1, surah, verse, startPage: pageOf(startIds[i]) }))

  return {
    totalVerses: total,

    // Everything the navigator needs: where each Surah, Juz and Hizb begins.
    index() {
      return {
        pages: 604,
        surahs: layout.surahs.map((s) => ({ ...s, startPage: within(pageStart, idOf(s.id, 1)), juz: within(juzStart, idOf(s.id, 1)) })),
        juzs: layout.juz.map(([surah, verse], i) => ({ juz: i + 1, surah, verse, startPage: within(pageStart, juzStart[i]) })),
        ...(rukuStart ? { rukus: layout_ruku(ruku, rukuStart, (id) => within(pageStart, id)) } : {}),
        hizbs: Array.from({ length: 60 }, (_, i) => {
          const [surah, verse] = layout.rub[i * 4]
          return { hizb: i + 1, surah, verse, startPage: within(pageStart, rubStart[i * 4]) }
        }),
      }
    },

    // The verses on one page of the Mushaf, in order, with their text and where each sits.
    page(n) {
      if (!Number.isInteger(n) || n < 1 || n > 604) throw bad('Page must be a whole number from 1 to 604.')
      const first = pageStart[n - 1]
      const last = n === 604 ? total : pageStart[n] - 1
      const verses = []
      for (let id = first; id <= last; id++) {
        const v = info(id)
        verses.push({ verseKey: v.verseKey, surah: v.surah, verse: v.verse, juz: v.juz, hizb: v.hizb, quarter: v.quarter, ...(v.ruku ? { ruku: v.ruku } : {}), text: text[v.surah - 1][v.verse - 1] })
      }
      const rows = rowsFor(n)
      return { page: n, juz: verses[0].juz, hizb: verses[0].hizb, verses, ...(rows ? { rows, linesSource: 'printed' } : {}) }
    },

    // Which page a verse is on (and its Juz and Hizb).
    locate(surah, verse) {
      if (!Number.isInteger(surah) || surah < 1 || surah > 114) throw bad('Surah must be a whole number from 1 to 114.')
      if (!Number.isInteger(verse) || verse < 1 || verse > text[surah - 1].length) throw bad(`Surah ${surah} has verses 1 to ${text[surah - 1].length}.`)
      return info(idOf(surah, verse))
    },
  }
}
