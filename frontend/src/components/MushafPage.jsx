import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useChapters } from '../context/Chapters.jsx'
import { BISMILLAH, arabicNumber, buildPageItems, itemsFromRows, fontName, firstWordFlags, surahsOnPage } from '../lib/mushaf.js'

// One real Mushaf page: the provider's lines, drawn with that page's own font (mode "glyph") or, if the font could not be loaded,
// with the plain Arabic text of the same words in the same lines (mode "text"). The text size is chosen so the widest line fills
// the page; every other line is then spread to the same width, as in print.
export default function MushafPage({ data, mode, selectedKey, onSelect, byId: byIdProp, headSurah }) {
  const ctx = useChapters()
  const ch = byIdProp ? { byId: byIdProp } : ctx
  const items = useMemo(() => (data.rows ? itemsFromRows(data.rows, ch.byId) : buildPageItems(data.lines, ch.byId)), [data.rows, data.lines, ch.byId])
  const flags = useMemo(() => firstWordFlags(items), [items])
  const bodyRef = useRef(null)
  const [size, setSize] = useState(null)

  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body) return undefined
    const fit = () => {
      const current = parseFloat(getComputedStyle(body).fontSize)
      let widest = 0
      body.querySelectorAll('.mp-line').forEach((ln) => {
        const gap = parseFloat(getComputedStyle(ln).columnGap) || 0
        const kids = [...ln.children]
        const natural = kids.reduce((a, k) => a + k.getBoundingClientRect().width, 0) + gap * Math.max(0, kids.length - 1)
        widest = Math.max(widest, natural / current)
      })
      const cs = getComputedStyle(body)
      const inner = body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) // the width the lines really have
      if (widest > 0 && inner > 0) setSize(Math.min(46, Math.max(12, Math.floor((inner / widest) * 0.995 * 10) / 10)))
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(body)
    return () => ro?.disconnect()
  }, [items, mode])

  const headC = ch.byId(headSurah || surahsOnPage(data.verses)[0])
  const names = surahsOnPage(data.verses).map((s) => ch.byId(s)?.nameSimple || `Surah ${s}`).join(' · ')
  const family = mode === 'glyph' ? `"${fontName(data.fontPage)}"` : 'var(--font-quran)'

  return (
    <section className="mp" data-testid="mushaf-page" data-mode={mode} aria-label={`Page ${data.page} of the Madinah Mushaf`}>
      <header className="mp-head">
        <span className="mp-head-side">{data.juz ? `Juz ${data.juz}` : ''}</span>
        <span className="mp-head-title">
          {headC && <span className="mp-head-ar" lang="ar" dir="rtl">{headC.nameArabic}</span>}
          <span className="mp-head-en">{headC?.nameSimple || names}</span>
        </span>
        <span className="mp-head-side mp-head-page">Page {data.page}</span>
      </header>
      <div className="mp-body" ref={bodyRef} lang="ar" dir="rtl" translate="no" style={size ? { fontSize: `${size}px` } : undefined}>
        {items.map((it, n) => {
          if (it.kind === 'surah') return <div key={`s${n}`} className="mp-surah" data-testid="mp-surah"><span>{it.name}</span></div>
          if (it.kind === 'bismillah') return <div key={`b${n}`} className="mp-bismillah">{BISMILLAH}</div>
          return (
            <div key={`l${it.line}`} className={`mp-line ${it.center ? 'mp-center' : ''}`} data-line={it.line} style={{ fontFamily: family }}>
              {it.words.map((w, i) => {
                const first = flags.get(`${it.line}:${i}`)
                const verse = Number(w.verseKey.split(':')[1])
                return (
                  <span
                    key={`${w.verseKey}:${w.position}`}
                    className={`qw ${w.verseKey === selectedKey ? 'qw-on' : ''}`}
                    data-verse={w.verseKey}
                    role={first ? 'button' : 'img'}
                    tabIndex={first ? 0 : undefined}
                    aria-label={w.type === 'end' ? `End of verse ${verse}` : first ? `Verse ${verse}: ${w.text}` : w.text}
                    aria-current={first && w.verseKey === selectedKey ? 'true' : undefined}
                    onClick={() => onSelect(w.verseKey)}
                    onKeyDown={first ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(w.verseKey) } } : undefined}
                  >
                    {mode === 'glyph' ? w.glyph : w.type === 'end' ? `﴿${arabicNumber(verse)}﴾` : w.text}
                  </span>
                )
              })}
            </div>
          )
        })}
      </div>
      <footer className="mp-foot">{arabicNumber(data.page)}</footer>
    </section>
  )
}
