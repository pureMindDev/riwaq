import { useEffect, useMemo, useRef, useState } from 'react'
import { LENGTHS, PLACES, SORTS, filterSurahs } from '../lib/surahFilter.js'

const PLACE_WORD = { makkah: 'Makki', madinah: 'Madani' }
const TABS = [['surah', 'Surah'], ['juz', 'Juz'], ['hizb', 'Hizb'], ['ruku', 'Ruku’'], ['page', 'Page'], ['ayah', 'Ayah']]

// The "Go to" sheet: find a Surah, or go to a Juz, Hizb, Ruku', page or verse.
export default function Navigator({ index, page, here, initialQuery = '', onGo, onJump, onClose }) {
  const tabs = TABS.filter(([k]) => k !== 'ruku' || (index.rukus && index.rukus.length))
  const [tab, setTab] = useState('surah')
  const [ay, setAy] = useState({ surah: here?.surah || 1, verse: String(here?.verse || 1) })
  const aySurah = index.surahs[ay.surah - 1]
  const ayVerse = /^\d{1,3}$/.test(ay.verse.trim()) && Number(ay.verse) >= 1 && Number(ay.verse) <= aySurah.versesCount ? Number(ay.verse) : null
  const [f, setF] = useState({ q: initialQuery, place: 'all', length: 'all', sort: 'mushaf' })
  const [text, setText] = useState(String(page))
  const searchRef = useRef(null)
  const shown = useMemo(() => filterSurahs(index.surahs, f), [index, f])
  const n = /^\d{1,3}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 604 ? Number(text) : null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  // typing "2:255" in the search box offers that verse
  const m = /^\s*(\d{1,3})\s*[:.]\s*(\d{1,3})\s*$/.exec(f.q)
  const typed = m && Number(m[1]) >= 1 && Number(m[1]) <= 114 && Number(m[2]) >= 1 && Number(m[2]) <= index.surahs[Number(m[1]) - 1].versesCount ? `${Number(m[1])}:${Number(m[2])}` : null
  const filtering = f.q.trim() !== '' || f.place !== 'all' || f.length !== 'all' || f.sort !== 'mushaf'

  useEffect(() => { searchRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="rd-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="rd-sheet" role="dialog" aria-modal="true" aria-label="Go to">
        <div className="rd-sheet-head">
          <div className="rd-tabs" role="group" aria-label="Go to by">
            {tabs.map(([k, label]) => <button key={k} type="button" className="rd-tab" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}
          </div>
          <button type="button" className="rd-x" aria-label="Close" onClick={onClose}>&times;</button>
        </div>
        <div className="rd-sheet-body">
          {tab === 'surah' && (
            <>
              <div className="rd-search">
                <label htmlFor="rd-q" className="lx-sr">Find a Surah</label>
                <input id="rd-q" ref={searchRef} type="search" value={f.q} onChange={set('q')} placeholder="Search by name, meaning or number" />
              </div>
              <div className="rd-filters">
                <div className="lx-chips" role="group" aria-label="Revealed in">
                  {PLACES.map((o) => <button key={o.value} type="button" className="lx-chip" aria-pressed={f.place === o.value} onClick={() => setF((x) => ({ ...x, place: o.value }))}>{o.value === 'all' ? 'All' : PLACE_WORD[o.value]}</button>)}
                </div>
                <select aria-label="Length" value={f.length} onChange={set('length')}>{LENGTHS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                <select aria-label="Order" value={f.sort} onChange={set('sort')}>{SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              </div>
              {typed && <button type="button" className="btn btn-primary rd-typed" onClick={() => onJump(typed)} data-testid="rd-typed">Go to ayah {typed}</button>}
              <p className="lx-count" aria-live="polite" data-testid="surah-count">
                <span>{shown.length} of {index.surahs.length} Surahs</span>
                {filtering && <button type="button" className="link-btn" onClick={() => setF({ q: '', place: 'all', length: 'all', sort: 'mushaf' })}>Clear</button>}
              </p>
              {shown.length === 0 && <p className="muted">No Surah matches.</p>}
              <ul className="rd-rows">
                {shown.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="rd-row" aria-current={here?.surah === s.id ? 'true' : undefined} onClick={() => onGo(s.startPage, `${s.id}:1`)} data-surah={s.id}>
                      <span className="rd-num">{s.id}</span>
                      <span className="rd-main"><strong>{s.nameSimple}</strong><small>{[s.translatedName, PLACE_WORD[s.revelationPlace], `${s.versesCount} verses`].filter(Boolean).join(' · ')}</small></span>
                      <span className="rd-side"><span lang="ar" dir="rtl" className="rd-ar">{s.nameArabic}</span><small>p. {s.startPage}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {tab === 'juz' && (
            <div className="rd-tiles" role="group" aria-label="Juz">
              {index.juzs.map((j) => (
                <button key={j.juz} type="button" className="rd-tile" aria-current={here?.juz === j.juz ? 'true' : undefined} aria-label={`Juz ${j.juz}, page ${j.startPage}`} onClick={() => onGo(j.startPage, `${j.surah}:${j.verse}`)}>
                  <strong>{j.juz}</strong><small>p. {j.startPage}</small>
                </button>
              ))}
            </div>
          )}
          {tab === 'hizb' && (
            <div className="rd-tiles" role="group" aria-label="Hizb">
              {index.hizbs.map((h) => (
                <button key={h.hizb} type="button" className="rd-tile" aria-current={here?.hizb === h.hizb ? 'true' : undefined} aria-label={`Hizb ${h.hizb}, page ${h.startPage}`} onClick={() => onGo(h.startPage, `${h.surah}:${h.verse}`)}>
                  <strong>{h.hizb}</strong><small>p. {h.startPage}</small>
                </button>
              ))}
            </div>
          )}
          {tab === 'ruku' && (
            <div className="rd-tiles" role="group" aria-label="Ruku’">
              {(index.rukus || []).map((r) => (
                <button key={r.ruku} type="button" className="rd-tile" aria-current={here?.ruku === r.ruku ? 'true' : undefined} aria-label={`Ruku’ ${r.ruku}, ${index.surahs[r.surah - 1].nameSimple} ${r.verse}`} onClick={() => onGo(r.startPage, `${r.surah}:${r.verse}`)}>
                  <strong>{r.ruku}</strong><small>{r.surah}:{r.verse}</small>
                </button>
              ))}
            </div>
          )}
          {tab === 'ayah' && (
            <form className="rd-pageform" onSubmit={(e) => { e.preventDefault(); if (ayVerse) onJump(`${ay.surah}:${ayVerse}`) }}>
              <label htmlFor="rd-ay-surah">Surah</label>
              <select id="rd-ay-surah" value={ay.surah} onChange={(e) => setAy({ surah: Number(e.target.value), verse: '1' })}>
                {index.surahs.map((s) => <option key={s.id} value={s.id}>{s.id}. {s.nameSimple} ({s.versesCount} verses)</option>)}
              </select>
              <label htmlFor="rd-ay-verse">Ayah (1 to {aySurah.versesCount})</label>
              <div>
                <input id="rd-ay-verse" inputMode="numeric" value={ay.verse} onChange={(e) => setAy((x) => ({ ...x, verse: e.target.value }))} aria-invalid={ayVerse === null} />
                <button type="submit" className="btn btn-primary" disabled={ayVerse === null}>Go</button>
              </div>
              {ayVerse === null && <p className="muted" role="alert">{aySurah.nameSimple} has {aySurah.versesCount} verses.</p>}
            </form>
          )}
          {tab === 'page' && (
            <form className="rd-pageform" onSubmit={(e) => { e.preventDefault(); if (n) onGo(n) }}>
              <label htmlFor="rd-page">Page of the Madinah Mushaf (1 to 604)</label>
              <div>
                <input id="rd-page" ref={searchRef} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={n === null} />
                <button type="submit" className="btn btn-primary" disabled={n === null}>Go</button>
              </div>
              {n === null && <p className="muted" role="alert">Enter a page number from 1 to 604.</p>}
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
