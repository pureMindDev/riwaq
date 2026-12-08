import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AsyncMessage from '../components/AsyncMessage.jsx'
import Attribution from '../components/Attribution.jsx'
import MushafPage from '../components/MushafPage.jsx'
import Player from '../components/Player.jsx'
import NotFound from './NotFound.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { useReciterAudio } from '../hooks/useReciterAudio.js'
import { usePrefs } from '../hooks/usePrefs.js'
import { api } from '../services/api.js'
import { prefs, READER_THEMES, READER_WIDTHS } from '../lib/prefs.js'
import { Icon } from '../components/Icons.jsx'
import { createOrder } from '../lib/reader.js'
import { typesetPage } from '../lib/typeset.js'
import { arabicNumber, surahsOnPage } from '../lib/mushaf.js'
import { LENGTHS, PLACES, SORTS, filterSurahs } from '../lib/surahFilter.js'

const PLACE_WORD = { makkah: 'Makki', madinah: 'Madani' }
const TABS = [['surah', 'Surah'], ['juz', 'Juz'], ['hizb', 'Hizb'], ['page', 'Page'], ['ayah', 'Ayah']]
const pageLink = (n, key) => `/listen/page/${n}${key ? `?v=${key}` : ''}`

// ---------------------------------------------------------------- navigator (Surah / Juz / Hizb / Page)
// "Read from here to here": choose a start and an end verse (any surah, any page) and the reader plays that stretch and
// loops back to the start when it reaches the end. The start/end chips below still work for "the verse I am on".
function RangePicker({ index, order, range, selected, onApply, onClear }) {
  const parse = (k) => order.parse(k) || { surah: 1, verse: 1 }
  const init = () => { const a = parse(range?.from || selected), b = parse(range?.to || range?.from || selected); return { fs: a.surah, fv: a.verse, ts: b.surah, tv: b.verse } }
  const [f, setF] = useState(init)
  useEffect(() => { if (range?.from && range?.to) setF(init()) }, [range?.from, range?.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = (id) => index.surahs[id - 1].versesCount
  const opts = (id) => Array.from({ length: count(id) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)
  const surahOpts = index.surahs.map((x) => <option key={x.id} value={x.id}>{x.id}. {x.nameSimple}</option>)
  const from = `${f.fs}:${f.fv}`, to = `${f.ts}:${f.tv}`
  const backwards = order.compare(from, to) > 0
  const setSurah = (side, id) => setF((c) => ({ ...c, [side === 'f' ? 'fs' : 'ts']: id, [side === 'f' ? 'fv' : 'tv']: 1 }))
  return (
    <div className="rd-rangepick" data-testid="range-picker">
      <div className="rd-rp-row">
        <span className="rd-rp-lab">From</span>
        <select aria-label="From surah" value={f.fs} onChange={(e) => setSurah('f', Number(e.target.value))}>{surahOpts}</select>
        <select aria-label="From ayah" value={f.fv} onChange={(e) => setF({ ...f, fv: Number(e.target.value) })}>{opts(f.fs)}</select>
      </div>
      <div className="rd-rp-row">
        <span className="rd-rp-lab">To</span>
        <select aria-label="To surah" value={f.ts} onChange={(e) => setSurah('t', Number(e.target.value))}>{surahOpts}</select>
        <select aria-label="To ayah" value={f.tv} onChange={(e) => setF({ ...f, tv: Number(e.target.value) })}>{opts(f.ts)}</select>
      </div>
      {backwards && <p className="muted small-print" role="alert">The end must come after the start.</p>}
      <div className="rd-rp-actions">
        <button type="button" className="btn btn-primary" disabled={backwards} onClick={() => onApply(from, to)}>Read this range</button>
        {range && <button type="button" className="link-btn" onClick={onClear}>Clear</button>}
      </div>
      {range?.from && range?.to && <p className="rd-range-on" data-testid="range-status">Reading {range.from} &rarr; {range.to}, then back to the start. Press play.</p>}
    </div>
  )
}

function Navigator({ index, page, here, initialQuery = '', onGo, onJump, onClose }) {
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
            {TABS.map(([k, label]) => <button key={k} type="button" className="rd-tab" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}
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

// ---------------------------------------------------------------- list view: the same page, verse by verse
function VerseList({ data, byId, selected, onSelect }) {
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

// ---------------------------------------------------------------- the reader
function ReaderPage({ page, index }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const settings = usePrefs()
  const order = useMemo(() => createOrder(index.surahs), [index])
  const byId = useCallback((id) => index.surahs[id - 1] || null, [index])
  const [nav, setNav] = useState(false)
  const [navQ, setNavQ] = useState('')
  const [repeatPage, setRepeatPage] = useState(false)
  const [fs, setFs] = useState(false)
  const [rangeOpen, setRangeOpen] = useState(false)
  const wide = useMedia('(min-width: 1000px)')
  const [range, setRange] = useState(() => {
    const a = order.parse(params.get('v')), b = order.parse(params.get('end'))
    return a && b && order.compare(a.key, b.key) <= 0 ? { from: a.key, to: b.key } : null
  })
  const rootRef = useRef(null)
  const scrollRef = useRef(null)
  const [fitH, setFitH] = useState(null)

  const pageData = useAsync(() => api.readerPage(page), [page])
  // The page area gets exactly the height that is left between the top bar and the player, and scrolls inside it, so the player
  // can never sit on top of verses. On a very short window the page scrolls normally and the player follows it.
  const shown = Boolean(pageData.data)
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return undefined
    const measure = () => {
      const nav = document.querySelector('.nav-bottom')
      const navH = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().height : 0
      const top = el.getBoundingClientRect().top + window.scrollY
      const h = Math.floor(window.innerHeight - top - navH - 10)
      setFitH(h >= 380 ? h : null)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [shown])
  useEffect(() => {
    if (!fitH) return undefined
    document.body.classList.add('rd-lock')
    return () => document.body.classList.remove('rd-lock')
  }, [fitH])

  useEffect(() => {
    const on = () => setFs(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  const data = pageData.data // while the next page loads the current one stays on screen, so turning pages does not flash
  const busy = pageData.status === 'loading'
  const ready = data && data.page === page ? data : null
  const keys = useMemo(() => (data ? data.verses.map((v) => v.verseKey) : []), [data])
  const asked = order.parse(params.get('v'))?.key
  const selected = asked && keys.includes(asked) ? asked : keys[0]
  const sel = data?.verses.find((v) => v.verseKey === selected)
  const printed = Boolean(data?.rows)
  const lines = useMemo(() => (data && !data.rows ? typesetPage(data.page, data.verses, byId) : []), [data, byId])
  const mushafData = useMemo(() => (data ? { page: data.page, fontPage: data.page, juz: data.juz, lines, rows: data.rows, verses: data.verses } : null), [data, lines])
  const view = settings.readerView
  const width = READER_WIDTHS.includes(settings.readerWidth) ? settings.readerWidth : 'comfortable'
  const narrow = useNarrow()
  const theme = READER_THEMES.includes(settings.readerTheme) ? settings.readerTheme : 'emerald'
  const dock = (settings.readerDock ?? (narrow ? 'mini' : 'open')) === 'mini' ? 'mini' : 'open'

  // remember where the reader is (only once that page has really loaded)
  useEffect(() => {
    if (!ready || !sel) return
    prefs.setLastPosition({ surah: sel.surah, surahName: byId(sel.surah)?.nameSimple, verse: sel.verse, page: ready.page })
  }, [ready, sel, byId])

  // keep the verse being read in view
  useEffect(() => {
    if (!ready) return
    const el = rootRef.current?.querySelector('.qw-on, .rd-verse-on')
    if (el?.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [ready, selected, view])

  // get the next page ready
  useEffect(() => { if (page < 604) api.readerPage(page + 1).catch(() => {}) }, [page])

  const goPage = useCallback((n, key) => { setNav(false); navigate(pageLink(n, key)); scrollRef.current?.scrollTo?.(0, 0); window.scrollTo?.(0, 0) }, [navigate])
  const select = useCallback((key) => setParams({ v: key }, { replace: true }), [setParams])
  const jump = useCallback((key, hintPage) => {
    if (!key) return
    if (keys.includes(key)) { select(key); return }
    if (hintPage) { goPage(hintPage, key); return }
    const { surah, verse } = order.parse(key)
    api.readerLocate(surah, verse).then((r) => goPage(r.page, key), () => {})
  }, [keys, select, goPage, order])

  // audio
  const surahs = useMemo(() => (data ? surahsOnPage(data.verses) : []), [data])
  const r = useReciterAudio(surahs)
  const url = selected ? r.urlByKey.get(selected) || null : null
  const prevKey = selected ? order.step(selected, -1) : null
  const nextKey = selected ? order.step(selected, 1) : null
  const looping = Boolean(range?.from && range?.to)
  const loopAll = looping || repeatPage
  const onNext = () => {
    if (repeatPage && !looping && selected === keys.at(-1)) { select(keys[0]); return }
    jump(looping && selected === range.to ? range.from : nextKey, page + 1)
  }
  const onPrev = () => {
    if (repeatPage && !looping && selected === keys[0]) { select(keys.at(-1)); return }
    jump(looping && selected === range.from ? range.to : prevKey, page - 1)
  }
  const audioLoading = r.reciters.status === 'loading' || r.audio.status === 'loading'
  let audioProblem = null
  if (r.reciters.status === 'error') audioProblem = <AsyncMessage status="error" error={r.reciters.error} onRetry={r.reciters.retry} />
  else if (r.audio.status === 'error') audioProblem = <AsyncMessage status="error" error={r.audio.error} onRetry={r.audio.retry} />
  let disabledReason = null
  if (audioLoading) disabledReason = 'Loading recitation…'
  else if (!audioProblem && selected && !url) disabledReason = 'No audio is available for this verse.'
  const muallimGone = r.list?.featured?.find((f) => f.key === 'minshawi-muallim' && !f.available)
  const applyRange = (from, to) => { setRange({ from, to }); jump(from) } // jump() finds the right page, even across pages and surahs
  const setEdge = (edge) => {
    if (!selected) return
    // a range is two ends; until both are set nothing loops. Setting an end that crosses the other one drops the other.
    setRange((cur) => {
      const next = { from: cur?.from ?? null, to: cur?.to ?? null, [edge]: selected }
      const other = edge === 'from' ? 'to' : 'from'
      if (next[other] && (edge === 'from' ? order.compare(next.from, next.to) > 0 : order.compare(next.from, next.to) > 0)) next[other] = null
      return next
    })
  }

  if (pageData.status === 'error' && !data) return <AsyncMessage status="error" error={pageData.error} onRetry={pageData.retry} />
  if (!data) return <AsyncMessage status="loading" loadingText="Opening the page…" />

  const verseName = sel ? `${byId(sel.surah)?.nameSimple || `Surah ${sel.surah}`} · verse ${sel.verse}` : ''
  const openNav = (q = '') => { setNavQ(q); setNav(true) }
  const toggleFs = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else rootRef.current?.requestFullscreen?.() }
  const canFs = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)
  const sizeButtons = (
    <div className="rd-seg" role="group" aria-label="Page size">
      <button type="button" aria-label="Smaller page" disabled={width === 'compact'} onClick={() => prefs.set({ readerWidth: READER_WIDTHS[READER_WIDTHS.indexOf(width) - 1] })}>A&minus;</button>
      <button type="button" aria-label="Larger page" disabled={width === 'large'} onClick={() => prefs.set({ readerWidth: READER_WIDTHS[READER_WIDTHS.indexOf(width) + 1] })}>A+</button>
    </div>
  )
  const THEME_LABEL = { emerald: 'Emerald', sand: 'Sand', white: 'White', night: 'Night' }
  const THEME_DOT = { emerald: '#0b3d2e', sand: '#f1deaa', white: '#ffffff', night: '#10231c' }
  const themeSwatches = (
    <div className="rd-themes" role="group" aria-label="Page colour">
      {READER_THEMES.map((t) => <button key={t} type="button" className="rd-theme" style={{ background: THEME_DOT[t] }} aria-label={`${THEME_LABEL[t]} page colour`} aria-pressed={theme === t} onClick={() => prefs.set({ readerTheme: t })} />)}
    </div>
  )
  const viewSeg = (
    <div className="rd-seg" role="group" aria-label="Reading view">
      <button type="button" aria-pressed={view === 'mushaf'} onClick={() => prefs.set({ readerView: 'mushaf' })}>Mushaf</button>
      <button type="button" aria-pressed={view === 'list'} onClick={() => prefs.set({ readerView: 'list' })}>List</button>
    </div>
  )
  const tools = <div className="rd-tools">{viewSeg}{sizeButtons}</div>
  const pageEl = view === 'mushaf'
    ? <MushafPage data={mushafData} mode="text" selectedKey={selected} onSelect={select} byId={byId} headSurah={sel?.surah} fitHeight={wide} />
    : <VerseList data={data} byId={byId} selected={selected} onSelect={select} />
  const note = <p className="muted small-print rd-note">{printed ? 'Pages and line breaks follow the printed Madinah Mushaf (1405H print). The letter shapes are a screen font, so line widths look a little different.' : 'Page boundaries follow the Madinah Mushaf. Lines are set by Riwaq and may break differently from the printed copy.'}</p>
  const credits = <p className="muted small-print">Text: Uthmani (Hafs) from quran-transcript (MIT). Page, Juz and Hizb starts: quran-meta (MIT). Printed line breaks: quran-madina-html, 1405H print (Waqf General Public License 2.0). Font: Amiri Quran (OFL).</p>
  const rangeEl = (
    <div className="rd-range" data-testid="range">
      {range ? (
        <>
          <span className="rd-range-on">{looping ? <>Repeating {range.from} &rarr; {range.to}</> : <>{range.from ? `Start ${range.from}` : `End ${range.to}`}: now choose the {range.from ? 'end' : 'start'}</>}</span>
          <button type="button" className="link-btn" onClick={() => setRange(null)}>Clear</button>
        </>
      ) : <span className="muted small-print">Repeat a range of verses:</span>}
      <button type="button" className="lx-chip" onClick={() => setEdge('from')} disabled={!selected}>Start here</button>
      <button type="button" className="lx-chip" onClick={() => setEdge('to')} disabled={!selected}>End here</button>
    </div>
  )
  const reciterSelect = r.list && r.list.length > 0 && (
    <select id="rd-reciter" aria-label="Reciter" value={r.reciter?.id ?? ''} onChange={(e) => { r.setSwitched(false); prefs.set({ reciterId: Number(e.target.value) }) }}>
      {r.list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.style ? ` (${x.style})` : ''}</option>)}
      {muallimGone && <option value="" disabled>{muallimGone.name}: not yet available</option>}
    </select>
  )
  const reciterNotes = (
    <>
      {r.usingFallback && <p className="status-note" role="note">Your saved reciter isn&rsquo;t available, so {r.reciter.name} is used instead.</p>}
      {audioProblem}
      {r.reciter?.kind === 'muallim' && <p className="muted small-print">{r.reciter.description}</p>}
      {muallimGone && <p className="muted small-print" data-testid="muallim-unavailable">{muallimGone.name}: not available yet (the audio service does not provide this recording).</p>}
    </>
  )
  const player = (variant, children) => (
    <Player
      variant={variant}
      url={url}
      verseLabel={verseName}
      hasPrev={loopAll || prevKey !== null}
      hasNext={loopAll || nextKey !== null}
      onPrev={onPrev}
      onNext={onNext}
      repeat={settings.repeat}
      autoAdvance={settings.autoAdvance || loopAll}
      onSettings={prefs.set}
      disabledReason={disabledReason}
    >{children}</Player>
  )
  const navigator = nav && <Navigator index={index} page={page} here={sel ? { surah: sel.surah, verse: sel.verse, juz: sel.juz, hizb: sel.hizb } : null} initialQuery={navQ} onGo={goPage} onJump={(key) => { setNav(false); jump(key) }} onClose={() => setNav(false)} />
  const position = (
    <span className="rd-where-meta" data-testid="rd-position">
      <span>Juz {sel?.juz ?? data.juz}</span><span>Hizb {sel?.hizb ?? data.hizb}</span><span>Page {data.page}</span><span>Ayah {sel ? `${sel.surah}:${sel.verse}` : ''}</span>
    </span>
  )
  const common = { ref: rootRef, 'data-width': width, 'data-theme': theme, 'data-fit': fitH ? '1' : undefined, style: fitH ? { height: `${fitH}px` } : undefined, 'data-testid': 'reader' }

  // ---------------------------------------------------------- desktop: selectors on top, page in the middle, player on the right
  if (wide) {
    const ayahs = Array.from({ length: byId(sel?.surah || 1)?.versesCount || 1 }, (_, i) => i + 1)
    return (
      <div className="rd rd-wide" {...common}>
        <div className="rd-topline">
          <div className="rd-search">
            <Icon name="search" size={18} />
            <input type="search" aria-label="Search Surah, meaning or number" placeholder="Search Surah, meaning…" value="" onChange={(e) => openNav(e.target.value)} onFocus={() => openNav('')} />
          </div>
          <Link to="/" className="btn btn-primary">My Progress</Link>
        </div>
        <div className="rd-selectors">
          <label className="rd-sel rd-sel-surah">Surah
            <select value={sel?.surah ?? ''} onChange={(e) => { const s = byId(Number(e.target.value)); goPage(s.startPage, `${s.id}:1`) }}>
              {index.surahs.map((x) => <option key={x.id} value={x.id}>{x.nameSimple} ({x.id})</option>)}
            </select>
          </label>
          <label className="rd-sel">Juz
            <select value={sel?.juz ?? ''} onChange={(e) => { const j = index.juzs[Number(e.target.value) - 1]; goPage(j.startPage, `${j.surah}:${j.verse}`) }}>
              {index.juzs.map((j) => <option key={j.juz} value={j.juz}>{j.juz}</option>)}
            </select>
          </label>
          <label className="rd-sel">Page
            <select value={page} onChange={(e) => goPage(Number(e.target.value))}>
              {Array.from({ length: 604 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="rd-sel">Ayah
            <select value={sel?.verse ?? ''} onChange={(e) => jump(`${sel.surah}:${e.target.value}`)}>
              {ayahs.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <span className="rd-spacer" />
          <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => goPage(page - 1)} aria-label="Previous page">&lsaquo; Previous</button>
          <button type="button" className="btn btn-primary" disabled={page >= 604} onClick={() => goPage(page + 1)} aria-label="Next page">Next &rsaquo;</button>
          <button type="button" className="btn btn-secondary" onClick={() => openNav('')} aria-haspopup="dialog" data-testid="rd-where">Go to&hellip;</button>
        </div>
        <p className="rd-pos">{position}</p>
        <div className="rd-wide-main">
          <div className="rd-scroll" ref={scrollRef} data-testid="rd-scroll">
            <div className={`rd-stage ${busy ? 'rd-busy' : ''}`} aria-busy={busy}>
              {pageEl}
              {pageData.status === 'error' && <AsyncMessage status="error" error={pageData.error} onRetry={pageData.retry} />}
              {note}
            </div>
          </div>
          <aside className="rd-side" aria-label="Reciter and player" data-testid="rd-dock">
            <section className="rd-card">
              <h3>Reciter</h3>
              <div className="rd-reciter-row">
                <span className="rd-avatar" aria-hidden="true">{(r.reciter?.name || '?').replace(/^(Sheikh|Shaykh|Qari|Imam)\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>
                {reciterSelect}
              </div>
              {reciterNotes}
            </section>
            <section className="rd-card">
              <h3>Player Controls</h3>
              {player('panel', (
                <>
                  <button type="button" className="pp-chip" aria-pressed={settings.repeat === 0} onClick={() => prefs.set({ repeat: settings.repeat === 0 ? 1 : 0 })}>Repeat Ayah</button>
                  <button type="button" className="pp-chip" aria-pressed={repeatPage} onClick={() => setRepeatPage((v) => !v)}>Repeat Page</button>
                </>
              ))}
            </section>
            <section className="rd-card">
              <h3>Read from&hellip; to&hellip;</h3>
              <RangePicker index={index} order={order} range={range} selected={selected} onApply={applyRange} onClear={() => setRange(null)} />
            </section>
            <section className="rd-card">
              <h3>View Mode</h3>
              {viewSeg}
              <details className="rd-options" data-testid="rd-options">
                <summary>Reciter &amp; repeat range</summary>
                <div className="rd-options-body">{rangeEl}<Attribution reciterName={r.reciter?.name} />{credits}</div>
              </details>
            </section>
            <section className="rd-card rd-tip"><strong>Tip</strong> Tap any verse to select it, then press play to hear it.</section>
          </aside>
        </div>
        <div className="rd-footer">
          <label className="rd-foot-item" title="No licensed translation is bundled yet">Translation
            <button type="button" className="rd-switch" role="switch" aria-checked="false" aria-disabled="true" aria-label="Translation (not available yet)" />
            <span className="muted small-print">Not available yet</span>
          </label>
          <span className="rd-foot-item">Font Size {sizeButtons}</span>
          <span className="rd-foot-item">Theme {themeSwatches}</span>
          {canFs && <button type="button" className="btn btn-secondary rd-fs" aria-pressed={fs} onClick={toggleFs}>{fs ? 'Exit Full Screen' : 'Full Screen'}</button>}
        </div>
        {navigator}
      </div>
    )
  }

  // ---------------------------------------------------------- phones and tablets: compact bar, page, slim player
  return (
    <div className="rd" {...common}>
      <div className="rd-bar">
        <button type="button" className="rd-where" onClick={() => openNav('')} aria-haspopup="dialog" data-testid="rd-where">
          <span className="rd-where-title">{sel ? byId(sel.surah)?.nameSimple : ''}<span lang="ar" dir="rtl">{sel ? byId(sel.surah)?.nameArabic : ''}</span></span>
          {position}
          <span className="rd-where-go" aria-hidden="true">Go to &#9662;</span>
        </button>
        {!narrow && tools}
      </div>

      <div className="rd-scroll" ref={scrollRef} data-testid="rd-scroll">
        {narrow && tools}
        <div className="rd-rangebar">
          <button type="button" className="btn btn-secondary" aria-expanded={rangeOpen} aria-controls="rd-rangecard" onClick={() => setRangeOpen((v) => !v)} data-testid="range-toggle">
            {range?.from && range?.to ? `Reading ${range.from} \u2192 ${range.to}` : 'Read from\u2026 to\u2026'}
          </button>
        </div>
        {rangeOpen && (
          <div className="rd-card rd-rangecard" id="rd-rangecard">
            <RangePicker index={index} order={order} range={range} selected={selected} onApply={(a, b) => { applyRange(a, b); setRangeOpen(false) }} onClear={() => setRange(null)} />
          </div>
        )}
        <div className={`rd-stage ${busy ? 'rd-busy' : ''}`} aria-busy={busy}>
          {pageEl}
          <nav className="rd-turn" aria-label="Pages">
            <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => goPage(page - 1)} aria-label="Previous page">&lsaquo; Previous page</button>
            <span className="rd-turn-n">{page} / 604</span>
            <button type="button" className="btn btn-secondary" disabled={page >= 604} onClick={() => goPage(page + 1)} aria-label="Next page">Next page &rsaquo;</button>
          </nav>
          {pageData.status === 'error' && <AsyncMessage status="error" error={pageData.error} onRetry={pageData.retry} />}
          {note}
        </div>

        <details className="rd-options" data-testid="rd-options">
          <summary>Reciter &amp; repeat range</summary>
          <div className="rd-options-body">
            {reciterNotes}
            <div className="rd-audio-top">
              {reciterSelect && <div className="field rd-reciter"><label htmlFor="rd-reciter">Reciter</label>{reciterSelect}</div>}
              {rangeEl}
            </div>
            <label className="rd-foot-item">Page colour {themeSwatches}</label>
            <Attribution reciterName={r.reciter?.name} />
            {credits}
          </div>
        </details>
      </div>

      <div className={`rd-dock ${dock === 'mini' ? 'rd-dock-mini' : ''}`} data-testid="rd-dock">
        <button type="button" className="rd-dock-toggle" aria-expanded={dock !== 'mini'} onClick={() => prefs.set({ readerDock: dock === 'mini' ? 'open' : 'mini' })}>
          {dock === 'mini' ? 'Show player details' : 'Hide player details'}
        </button>
        {player(undefined)}
      </div>

      {navigator}
    </div>
  )
}

function useMedia(q) {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(q).matches))
  useEffect(() => {
    const m = window.matchMedia?.(q)
    if (!m) return undefined
    const on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return narrow
}
const useNarrow = () => useMedia('(max-width: 700px)')

function useIndex() { return useAsync(() => api.readerIndex(), []) }

// /listen/page/:n
export default function Reader() {
  const { n } = useParams()
  const index = useIndex()
  if (!/^\d{1,3}$/.test(n || '') || Number(n) < 1 || Number(n) > 604) return <NotFound />
  if (index.status !== 'success') return <AsyncMessage status={index.status} error={index.error} onRetry={index.retry} loadingText="Opening the Mushaf…" />
  return <ReaderPage page={Number(n)} index={index.data} />
}

// /listen: back to where the learner was, or the first page
export function ReaderEntry() {
  const { lastPosition } = usePrefs()
  const [target, setTarget] = useState(lastPosition?.page ? pageLink(lastPosition.page, `${lastPosition.surah}:${lastPosition.verse}`) : null)
  useEffect(() => {
    if (target) return
    if (!lastPosition) { setTarget('/listen/page/1'); return }
    api.readerLocate(lastPosition.surah, lastPosition.verse).then((r) => setTarget(pageLink(r.page, `${lastPosition.surah}:${lastPosition.verse}`)), () => setTarget('/listen/page/1'))
  }, [target, lastPosition])
  return target ? <Navigate to={target} replace /> : <AsyncMessage status="loading" loadingText="Opening the Mushaf…" />
}

// Older links: /listen/:surah, ?v=, ?from=&to=  ->  the page that holds that verse
export function LegacyListen() {
  const { surah } = useParams()
  const [params] = useSearchParams()
  const [target, setTarget] = useState(null)
  const s = Number(surah)
  const v = Number(params.get('from') || params.get('v') || 1)
  const to = Number(params.get('to'))
  useEffect(() => {
    if (!Number.isInteger(s) || !Number.isInteger(v)) { setTarget(false); return }
    api.readerLocate(s, v).then((r) => setTarget(`${pageLink(r.page, `${s}:${v}`)}${Number.isInteger(to) && to >= v ? `&end=${s}:${to}` : ''}`), () => setTarget(false))
  }, [s, v, to])
  if (target === false) return <NotFound />
  return target ? <Navigate to={target} replace /> : <AsyncMessage status="loading" loadingText="Opening the Mushaf…" />
}
