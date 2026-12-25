import { arabicNumber } from '../lib/mushaf.js'

// The same page, verse by verse.
export default function VerseList({ data, byId, selected, onSelect }) {
  let prevSurah = null
  return (
    <section className="rd-list" data-testid="verse-list" aria-label={`Page ${data.page}, verse by verse`}>
      {data.verses.map((v) => {
        const head = v.surah !== prevSurah && v.verse === 1 ? byId(v.surah) : null
        prevSurah = v.surah
        return (
          <div key={v.verseKey}>
            {head && <div className="rd-list-surah" lang="ar">{head.nameArabic}</div>}
            <button type="button" className={`rd-verse ${v.verseKey === selected ? 'rd-verse-on' : ''}`} data-verse={v.verseKey}
              aria-current={v.verseKey === selected ? 'true' : undefined} onClick={() => onSelect(v.verseKey)}>
              <span className="rd-verse-ref">{v.verseKey}</span>
              <span lang="ar" dir="rtl" translate="no" className="rd-verse-text">{v.text} <span className="rd-end">﴿{arabicNumber(v.verse)}﴾</span></span>
            </button>
          </div>
        )
      })}
    </section>
  )
}
