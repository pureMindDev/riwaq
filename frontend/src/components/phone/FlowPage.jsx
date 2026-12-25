import { useMemo } from 'react'
import MushafPage from '../MushafPage.jsx'
import { BISMILLAH, arabicNumber } from '../../lib/mushaf.js'
import { typesetPage } from '../../lib/typeset.js'
import { inRange } from '../../lib/scopes.js'

// One Mushaf page for the phone reader. Three styles: flowing text (big, wraps to the screen), the printed page, or verse by verse.
// Only the verses inside the chosen section are shown (a Surah view stops where the Surah stops, even on a shared page).
const NO_BISMILLAH = new Set([1, 9])

function Heading({ surah }) {
  return (
    <header className="fl-surah" data-surah-head={surah.id}>
      <span className="fl-surah-ar" lang="ar">{surah.nameArabic}</span>
      <span className="fl-surah-en">{surah.id}. {surah.nameSimple}{surah.translatedName ? ` · ${surah.translatedName}` : ''}</span>
      {!NO_BISMILLAH.has(surah.id) && <span className="fl-bism" lang="ar" dir="rtl">{BISMILLAH}</span>}
    </header>
  )
}

export default function FlowPage({ data, range, order, byId, view, selected, onTap, bookmarks }) {
  const verses = useMemo(() => data.verses.filter((v) => inRange(order, range, v.verseKey)), [data, range, order])
  const lines = useMemo(() => (view === 'mushaf' && !data.rows ? typesetPage(data.page, data.verses, byId) : []), [view, data, byId])
  const mushafData = useMemo(() => ({ page: data.page, fontPage: data.page, juz: data.juz, lines, rows: data.rows, verses: data.verses }), [data, lines])
  if (!verses.length) return null
  const saved = new Set(bookmarks)
  const key = (e, k) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(k) } }

  let body
  if (view === 'mushaf') {
    body = <MushafPage data={mushafData} mode="text" selectedKey={selected} onSelect={onTap} byId={byId} headSurah={verses[0].surah} />
  } else if (view === 'list') {
    let prev = null
    body = verses.map((v) => {
      const head = v.verse === 1 && v.surah !== prev ? byId(v.surah) : null
      prev = v.surah
      return (
        <div key={v.verseKey}>
          {head && <Heading surah={head} />}
          <button type="button" className={`rd-verse fl-row${v.verseKey === selected ? ' rd-verse-on fl-on' : ''}`} data-verse={v.verseKey} onClick={() => onTap(v.verseKey)} aria-current={v.verseKey === selected ? 'true' : undefined}>
            <span className="rd-verse-ref">{v.verseKey}{saved.has(v.verseKey) ? ' ★' : ''}</span>
            <span lang="ar" dir="rtl" translate="no" className="rd-verse-text fl-ar">{v.text} <span className="rd-end">﴿{arabicNumber(v.verse)}﴾</span></span>
          </button>
        </div>
      )
    })
  } else {
    // flowing text: verses run together in paragraphs, a new paragraph (with a heading) where a Surah begins
    const blocks = []
    let para = []
    const flush = () => { if (para.length) { blocks.push(<p key={`p${blocks.length}`} className="fl-text fl-ar" lang="ar" dir="rtl" translate="no">{para}</p>); para = [] } }
    for (const v of verses) {
      if (v.verse === 1) { flush(); const s = byId(v.surah); if (s) blocks.push(<Heading key={`h${v.surah}`} surah={s} />) }
      para.push(
        <span key={v.verseKey} className={`fl-v${v.verseKey === selected ? ' fl-on' : ''}${saved.has(v.verseKey) ? ' fl-saved' : ''}`} data-verse={v.verseKey} role="button" tabIndex={0}
          aria-label={`Verse ${v.verseKey}`} aria-current={v.verseKey === selected ? 'true' : undefined} onClick={() => onTap(v.verseKey)} onKeyDown={(e) => key(e, v.verseKey)}>
          {v.text}<span className="fl-end"> ﴿{arabicNumber(v.verse)}﴾ </span>
        </span>,
      )
    }
    flush()
    body = blocks
  }
  return (
    <section className="fl-page" data-page={data.page} aria-label={`Page ${data.page}`}>
      <div className="fl-tag"><span>Page {data.page}</span></div>
      {body}
    </section>
  )
}
