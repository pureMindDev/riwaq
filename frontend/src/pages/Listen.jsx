import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import AsyncMessage from '../components/AsyncMessage.jsx'
import PassageViewer from '../components/PassageViewer.jsx'
import MushafReader from '../components/MushafReader.jsx'
import { useChapters } from '../context/Chapters.jsx'
import { usePrefs } from '../hooks/usePrefs.js'
import { prefs } from '../lib/prefs.js'
import { api } from '../services/api.js'
import { useAsync } from '../hooks/useAsync.js'
import { LENGTHS, PLACES, SORTS, describeRanges, filterSurahs, parseBounded, passageLink } from '../lib/surahFilter.js'
import { availableKinds, sectionFor, sectionsOf, verseRange } from '../lib/sections.js'

const MODES = [['surah', 'Surah'], ['juz', 'Juz'], ['page', 'Page']]
const PLACE_WORD = { makkah: 'Makki', madinah: 'Madani' }
const EMPTY = { q: '', place: 'all', length: 'all', sort: 'mushaf' }

function Row({ to, num, title, meta, sub, arabic }) {
  return (
    <li>
      <Link to={to} className="lx-row">
        <span className="lx-num"><span>{num}</span></span>
        <span className="lx-main">
          <strong>{title}</strong>
          <span className="lx-meta">{meta}</span>
          {sub && <span className="lx-sub">{sub}</span>}
        </span>
        {arabic && <span lang="ar" dir="rtl" translate="no" className="lx-arabic">{arabic}</span>}
      </Link>
    </li>
  )
}

function PassageRows({ ranges }) {
  const ch = useChapters()
  const rows = describeRanges(ranges, ch.byId)
  return (
    <ul className="lx-list" data-testid="passage-rows">
      {rows.map((r) => (
        <Row key={`${r.surah}:${r.from}`} to={passageLink(r)} num={r.surah} title={r.name}
          meta={r.whole ? 'Whole Surah' : `Verses ${r.from} to ${r.to}`} arabic={ch.byId(r.surah)?.nameArabic} />
      ))}
    </ul>
  )
}

function ByJuz() {
  const [juz, setJuz] = useState(1)
  const juzs = useAsync(() => api.juzs(), [])
  const current = juzs.data?.find((j) => j.juz === juz)
  return (
    <>
      <div className="lx-tiles" role="group" aria-label="Juz">
        {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" className="lx-tile" aria-pressed={juz === n} aria-label={`Juz ${n}`} onClick={() => setJuz(n)}>{n}</button>
        ))}
      </div>
      <h2 className="lx-h">Juz {juz}</h2>
      <AsyncMessage status={juzs.status} error={juzs.error} onRetry={juzs.retry} loadingText="Loading Juz…" />
      {juzs.status === 'success' && !current && <p className="muted">This source has no details for Juz {juz}.</p>}
      {current && <PassageRows ranges={current.ranges} />}
    </>
  )
}

function PageFallback({ page }) {
  const p = useAsync(() => api.page(page), [page])
  return (
    <>
      <AsyncMessage status={p.status} error={p.error} onRetry={p.retry} loadingText="Loading page…" />
      {p.status === 'success' && <PassageRows ranges={p.data.ranges} />}
    </>
  )
}

function ByPage() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(() => String(parseBounded(params.get('p') ?? '', 1, 604) ?? 1))
  const n = parseBounded(text, 1, 604)
  useEffect(() => { if (n !== null) setParams({ tab: 'page', p: String(n) }, { replace: true }) }, [n, setParams])
  const go = (d) => setText(String(Math.min(604, Math.max(1, (n ?? 1) + d))))
  return (
    <>
      <div className="lx-pager">
        <button type="button" className="lx-step" onClick={() => go(-1)} disabled={n === null || n <= 1} aria-label="Previous page">&lsaquo;</button>
        <div className="lx-pageinput">
          <label htmlFor="page-input">Page of the Madinah Mushaf</label>
          <div>
            <input id="page-input" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={n === null} />
            <span>of 604</span>
          </div>
        </div>
        <button type="button" className="lx-step" onClick={() => go(1)} disabled={n === null || n >= 604} aria-label="Next page">&rsaquo;</button>
      </div>
      {n === null && <p className="muted" role="alert">Enter a page number from 1 to 604.</p>}
      {n !== null && <MushafReader page={n} fallback={<PageFallback page={n} />} />}
    </>
  )
}

function SurahList() {
  const ch = useChapters()
  const { lastPosition } = usePrefs()
  const [params, setParams] = useSearchParams()
  const [mode, setMode] = useState(() => (['juz', 'page'].includes(params.get('tab')) ? params.get('tab') : 'surah'))
  const [open, setOpen] = useState(false)
  const [f, setF] = useState(EMPTY)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const shown = filterSurahs(ch.chapters, f)
  const active = ['place', 'length', 'sort'].filter((k) => f[k] !== EMPTY[k]).length
  const filtering = active > 0 || f.q.trim() !== ''

  return (
    <>
      <PageHeader title="Listen & Practise" intro="Choose a Surah, Juz or page, follow the text, and listen to a reference recitation." />
      {lastPosition && (
        <Link className="lx-resume" to={`/listen/${lastPosition.surah}?v=${lastPosition.verse}`}>
          <span>
            <small>Continue where you left off</small>
            <strong>{lastPosition.surahName || `Surah ${lastPosition.surah}`}, verse {lastPosition.verse}</strong>
          </span>
          <span className="lx-go" aria-hidden="true">&rarr;</span>
        </Link>
      )}
      <AsyncMessage status={ch.status} error={ch.error} onRetry={ch.retry} loadingText="Loading Surahs…" />
      {ch.status === 'success' && (
        <>
          <div className="lx-tabs" role="group" aria-label="Browse by">
            {MODES.map(([key, label]) => (
              <button key={key} type="button" className="lx-tab" aria-pressed={mode === key} onClick={() => { setMode(key); setParams(key === 'surah' ? {} : { tab: key }, { replace: true }) }}>{label}</button>
            ))}
          </div>
          {mode === 'juz' && <ByJuz />}
          {mode === 'page' && <ByPage />}
          {mode === 'surah' && (
            <>
              <div className="lx-searchbar">
                <div className="lx-search">
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  <label htmlFor="surah-search" className="lx-sr">Find a Surah</label>
                  <input id="surah-search" type="search" value={f.q} onChange={set('q')} placeholder="Search Surah by name, meaning or number" />
                </div>
                <button type="button" className="lx-filterbtn" aria-expanded={open} aria-controls="lx-filters" onClick={() => setOpen((o) => !o)}>
                  Filters{active > 0 && <span className="lx-badge">{active}</span>}
                </button>
              </div>
              {open && (
                <div className="lx-filters" id="lx-filters">
                  <div className="field">
                    <label htmlFor="f-place">Revealed in</label>
                    <select id="f-place" value={f.place} onChange={set('place')}>{PLACES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  </div>
                  <div className="field">
                    <label htmlFor="f-length">Length</label>
                    <select id="f-length" value={f.length} onChange={set('length')}>{LENGTHS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  </div>
                  <div className="field">
                    <label htmlFor="f-sort">Order</label>
                    <select id="f-sort" value={f.sort} onChange={set('sort')}>{SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  </div>
                </div>
              )}
              <p className="lx-count" aria-live="polite" data-testid="surah-count">
                <span>{shown.length} of {ch.chapters.length} Surahs</span>
                {filtering && <button type="button" className="link-btn" onClick={() => setF(EMPTY)}>Clear filters</button>}
              </p>
              {shown.length === 0 && <p className="muted">No Surah matches these filters.</p>}
              <ul className="lx-list">
                {shown.map((c) => (
                  <Row key={c.id} to={`/listen/${c.id}`} num={c.id} title={c.nameSimple}
                    meta={[PLACE_WORD[c.revelationPlace], `${c.versesCount} verses`].filter(Boolean).join(' · ')}
                    sub={c.translatedName} arabic={c.nameArabic} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <p className="muted"><Link to="/recite">Try Recitation Check (experimental)</Link></p>
    </>
  )
}

function SurahView({ id }) {
  const ch = useChapters()
  const [params, setParams] = useSearchParams()
  const chapter = ch.byId(id)
  const max = chapter?.versesCount ?? 1
  const asVerse = (k) => parseBounded(params.get(k) ?? '', 1, max)
  const rangeFrom = asVerse('from')
  const rangeTo = asVerse('to')
  const ranged = rangeFrom !== null && rangeTo !== null && rangeFrom <= rangeTo && !(rangeFrom === 1 && rangeTo === max)

  // The Surah's verses (with their page, juz, hizb ... numbers) decide which ways of reading are on offer.
  const all = useAsync(() => api.verses(id), [id], { enabled: Boolean(chapter) })
  const kinds = useMemo(() => (all.data ? availableKinds(all.data.verses) : []), [all.data])
  const by = kinds.find((k) => k.key === params.get('by'))?.key || null
  const sections = useMemo(() => (by && all.data ? sectionsOf(all.data.verses, by) : []), [by, all.data])
  const current = useRef(Number(params.get('v')) || 1) // the verse being read, to keep the place when the way of reading changes
  const wanted = Number(params.get('sec'))
  const section = by ? sections.find((x) => x.id === wanted) || sectionFor(sections, current.current) : null

  const first = section ? section.from : ranged ? rangeFrom : 1
  const last = section ? section.to : ranged ? rangeTo : max
  const start = Math.min(Math.max(Number(params.get('v')) || first, first), last)
  const onVerse = useCallback(
    (verse) => { current.current = verse; prefs.setLastPosition({ surah: id, surahName: chapter?.nameSimple, verse }) },
    [id, chapter?.nameSimple],
  )
  const choose = (kind, sec) => {
    const next = {}
    if (kind) { next.by = kind; if (sec) next.sec = String(sec) }
    setParams(next, { replace: true })
  }
  const at = section ? sections.indexOf(section) : -1
  const onMushafVerse = useCallback((key) => {
    const [s, v] = key.split(':').map(Number)
    if (s === id) current.current = v
    prefs.setLastPosition({ surah: s, surahName: ch.byId(s)?.nameSimple, verse: v })
  }, [id, ch])
  const viewer = <PassageViewer surah={id} from={first} to={last} startVerse={start} onVerseChange={onVerse} defaultLayout="page" offerLayout />

  if (ch.status !== 'success') {
    return <><PageHeader title="Listen & Practise" /><AsyncMessage status={ch.status} error={ch.error} onRetry={ch.retry} /></>
  }
  if (!chapter) {
    return <><PageHeader title="Surah not found" /><p><Link to="/listen">Back to all Surahs</Link></p></>
  }
  // A link such as ?by=page must not flash the plain layout while the page and Juz numbers are still arriving.
  const waiting = Boolean(params.get('by')) && all.status === 'loading'
  const reading = section
    ? `${section.label}: ${verseRange(section)} of ${chapter.versesCount}.`
    : ranged ? `Verses ${first} to ${last} of ${chapter.versesCount}.` : `${chapter.versesCount} verses.`
  return (
    <>
      <p><Link to="/listen">&larr; All Surahs</Link></p>
      <PageHeader title={`${chapter.id}. ${chapter.nameSimple}`} intro={`${reading} Tap a verse to select it, then press Play.`} />
      {kinds.length > 0 && (
        <div className="lx-readby" data-testid="read-by">
          <span className="lx-readby-label" id="readby-label">Read by</span>
          <div className="lx-chips" role="group" aria-labelledby="readby-label">
            <button type="button" className="lx-chip" aria-pressed={!by && !ranged} onClick={() => choose(null)}>Whole Surah</button>
            {kinds.map((k) => (
              <button key={k.key} type="button" className="lx-chip" aria-pressed={by === k.key}
                onClick={() => choose(k.key, sectionFor(sectionsOf(all.data.verses, k.key), current.current)?.id)}>{k.label}</button>
            ))}
          </div>
        </div>
      )}
      {section && (
        <div className="lx-sectionnav" data-testid="section-nav">
          <button type="button" className="lx-step" aria-label={`Previous ${by}`} disabled={at <= 0} onClick={() => choose(by, sections[at - 1].id)}>&lsaquo;</button>
          <select aria-label="Section" value={section.id} onChange={(e) => choose(by, Number(e.target.value))}>
            {sections.map((x) => <option key={x.id} value={x.id}>{x.label} &middot; {verseRange(x)}</option>)}
          </select>
          <button type="button" className="lx-step" aria-label={`Next ${by}`} disabled={at >= sections.length - 1} onClick={() => choose(by, sections[at + 1].id)}>&rsaquo;</button>
        </div>
      )}
      {!section && ranged && <p><Link to={`/listen/${id}`}>Show the whole Surah</Link></p>}
      {waiting ? <AsyncMessage status="loading" loadingText="Loading…" /> : by === 'page' && section
        ? <MushafReader page={section.id} selectedKey={`${id}:${start}`} onVerse={onMushafVerse} fallback={viewer} />
        : viewer}
    </>
  )
}

export default function Listen() {
  const { surah } = useParams()
  if (!surah) return <SurahList />
  const id = Number(surah)
  if (!Number.isInteger(id)) return <PageHeader title="Surah not found" />
  return <SurahView id={id} />
}
