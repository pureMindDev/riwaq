// Which Surahs and verse audio does YOUR Quran Foundation account actually serve?
//
//   node --env-file=.env scripts/check-quran-coverage.js [reciterId] [--audio]
//   node --env-file=.env scripts/check-quran-coverage.js --reciters     (lists reciters; says whether Al-Minshawi Mu'allim is served)
//
//   node --env-file=.env scripts/check-quran-coverage.js --mushaf-page=1               (one real Mushaf page, line by line)
//   node --env-file=.env scripts/check-quran-coverage.js --chapter-reciters [probe=ID]   (the separate whole-surah catalogue)
//
// For all 114 Surahs it asks the provider for the verse text and (with --audio, needs a reciterId) the verse audio,
// and prints a table of what is missing. Run it with QF_ENV=prelive and again with QF_ENV=production to see the difference.
// Nothing is stored. The site itself never limits Surahs: it shows whatever the provider returns, and says so when a
// Surah or its audio is unavailable. (Qur'an text and audio are fetched live; this project does not store them.)
import { pathToFileURL } from 'node:url'
import { loadConfig } from '../config/index.js'
import { createQuranService } from '../services/quranFoundation.js'
import { minshawiMuallimFrom } from '../utils/reciters.js'

export async function runCoverage({ quran, reciterId = null, log = console.log, concurrency = 4 }) {
  const chapters = await quran.listChapters()
  const rows = new Array(chapters.length)
  let next = 0
  async function worker() {
    while (next < chapters.length) {
      const i = next++
      const c = chapters[i]
      const row = { id: c.id, verses: c.versesCount, text: 'ok', audio: reciterId ? 'ok' : 'skipped' }
      try { await quran.getVerses(c.id) } catch (e) { row.text = e.code || 'error' }
      if (reciterId) {
        try {
          const files = await quran.getChapterAudio(c.id, reciterId)
          const have = new Set(files.map((f) => f.verseKey))
          const missing = []
          for (let v = 1; v <= c.versesCount; v++) if (!have.has(`${c.id}:${v}`)) missing.push(v)
          if (missing.length) row.audio = `missing ${missing.length} of ${c.versesCount}`
        } catch (e) { row.audio = e.code || 'error' }
      }
      rows[i] = row
      log(`${String(c.id).padStart(3)}  ${String(c.versesCount).padStart(3)} verses  text: ${row.text}  audio: ${row.audio}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, chapters.length) }, worker))
  return {
    chapters: chapters.length,
    textOk: rows.filter((r) => r.text === 'ok').length,
    audioOk: rows.filter((r) => r.audio === 'ok').length,
    textMissing: rows.filter((r) => r.text !== 'ok').map((r) => r.id),
    audioMissing: rows.filter((r) => r.audio !== 'ok' && r.audio !== 'skipped').map((r) => r.id),
    rows,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const reciterId = Number(args.find((a) => /^\d+$/.test(a))) || null
  const config = loadConfig()
  const quran = createQuranService({ config })
  if (!quran.configured) { console.error('Set QF_CLIENT_ID and QF_CLIENT_SECRET in .env first.'); process.exit(2) }
  const mp = args.find((a) => /^--mushaf-page=\d+$/.test(a))
  if (mp) {
    // One real Mushaf page, line by line, as the app would draw it. Use it to see what your account really returns.
    const n = Number(mp.split('=')[1])
    try {
      const d = await quran.getMushafPage(n)
      console.log(`Page ${d.page} (font page ${d.fontPage}${d.juz ? `, Juz ${d.juz}` : ''}): ${d.lines.length} lines, ${d.lines.reduce((a, l) => a + l.words.length, 0)} words, ${d.verses.length} verses.`)
      for (const l of d.lines) console.log(`  line ${String(l.line).padStart(2)}: ${String(l.words.length).padStart(2)} words, verses ${[...new Set(l.words.map((w) => w.verseKey))].join(' ')}${l.surahStart ? `   <- Surah ${l.surahStart} begins` : ''}`)
      const missing = [...Array(15)].map((_, i) => i + 1).filter((i) => !d.lines.some((l) => l.line === i))
      console.log(missing.length ? `Lines with no words (Surah headings, Bismillah or the page is short): ${missing.join(', ')}` : 'All 15 lines have words.')
      console.log(`Font: https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/p${String(d.fontPage).padStart(3, '0')}.woff2`)
    } catch (e) { console.log(`Could not load page ${n}: ${e.code || ''} ${e.message}`); process.exit(1) }
    process.exit(0)
  }
  if (args.includes('--chapter-reciters')) {
    // The WHOLE-SURAH catalogue (separate ids). Prints every entry that looks like Al-Minshawi, and the raw answer for one
    // chapter so the real response shape can be checked before any code relies on it.
    let list
    try { list = await quran.listChapterReciters() } catch (e) { console.log(`Could not list chapter reciters: ${e.code || ''} ${e.message}`); process.exit(1) }
    console.log(`${list.length} whole-surah reciters. Entries that look like Al-Minshawi:`)
    const mins = list.filter((r) => /min?sha?w[iy]/i.test(r.name))
    for (const r of mins) console.log(`  id ${r.id}  ${r.name}  style: ${r.style ?? '(none)'}`)
    if (!mins.length) console.log('  (none)')
    const m = minshawiMuallimFrom(list)
    console.log(m.available
      ? `\nA teacher-and-student entry IS listed: id ${m.recitations.join(', ')}.`
      : "\nNo entry is clearly the Mu'allim (teacher and student) recording. Do not assume one of the entries above is it: listen first and check its description with the Quran Foundation.")
    const probeId = Number(args.find((a) => /^probe=\d+$/.test(a))?.slice(6)) || m.recitations[0]
    if (probeId) {
      try {
        const raw = await quran.probe(`/chapter_recitations/${probeId}/1`)
        console.log(`\nRaw answer for /chapter_recitations/${probeId}/1:\n${JSON.stringify(raw, null, 2).slice(0, 1500)}`)
      } catch (e) { console.log(`\n/chapter_recitations/${probeId}/1 failed: ${e.code || ''} ${e.message}`) }
    } else if (mins.length) {
      console.log(`\nTo see the raw audio answer for an entry: ... check-quran-coverage.js --chapter-reciters probe=${mins[0].id}`)
    }
    process.exit(0)
  }
  if (args.includes('--reciters')) {
    const list = await quran.listReciters()
    for (const r of list) console.log(`  ${String(r.id).padStart(4)}  ${r.name}${r.style ? ` (${r.style})` : ''}`)
    const m = minshawiMuallimFrom(list)
    console.log(m.available
      ? `\nAl-Minshawi Mu'allim (teacher and student repetition): AVAILABLE, recitation id ${m.recitations.join(', ')}. Check its audio with: ... check-quran-coverage.js ${m.recitations[0]} --audio`
      : "\nAl-Minshawi Mu'allim (teacher and student repetition): NOT served by this account/environment. Riwaq shows it as 'not yet available'. Try QF_ENV=production, and ask the Quran Foundation if it is missing there too.")
    process.exit(0)
  }
  if (args.includes('--audio') && !reciterId) {
    const list = await quran.listReciters()
    console.log('Pass one of these reciter ids, e.g. `... check-quran-coverage.js 7 --audio`:')
    for (const r of list) console.log(`  ${r.id}  ${r.name}${r.style ? ` (${r.style})` : ''}`)
    process.exit(2)
  }
  console.log(`Environment: ${quran.environment}`)
  const out = await runCoverage({ quran, reciterId })
  console.log(`\nChapters listed: ${out.chapters} of 114. Text complete: ${out.textOk}. Audio complete: ${reciterId ? out.audioOk : 'not checked'}.`)
  if (out.chapters !== 114) console.log('The provider lists fewer than 114 chapters for this account/environment.')
  if (out.textMissing.length) console.log(`Text missing for Surahs: ${out.textMissing.join(', ')}`)
  if (out.audioMissing.length) console.log(`Audio missing for Surahs: ${out.audioMissing.join(', ')}`)
}
