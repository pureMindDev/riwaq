import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import AsyncMessage from '../components/AsyncMessage.jsx'
import PassageViewer from '../components/PassageViewer.jsx'
import { useChapters } from '../context/Chapters.jsx'
import { usePrefs } from '../hooks/usePrefs.js'
import { prefs } from '../lib/prefs.js'
import { api } from '../services/api.js'
import { useAsync } from '../hooks/useAsync.js'
import { LENGTHS, PLACES, SORTS, describeRanges, filterSurahs, parseBounded, passageLink } from '../lib/surahFilter.js'

const MODES = [['surah', 'Surah'], ['juz', 'Juz'], ['page', 'Page']]

function PassageRows({ ranges }) {
  const ch = useChapters()
  const rows = describeRanges(ranges, ch.byId)
  return (
    <ul className="surah-list" data-testid="passage-rows">
      {rows.map((r) => (
        <li key={`${r.surah}:${r.from}`}>
          <Link to={passageLink(r)} className="surah-link">
            <span className="surah-num">{r.surah}</span>
            <span className="surah-names">
              <strong>{r.name}</strong>
              <span className="muted">{r.whole ? 'Whole Surah' : `Verses ${r.from} to ${r.to}`}</span>
            </span>
          </Link>
        </li>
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
      <div className="field">
        <label htmlFor="juz-select">Juz</label>
        <select id="juz-select" value={juz} onChange={(e) => setJuz(Number(e.target.value))}>
          {Array.from({ length: 30 }, (_, i) => <option key={i + 1} value={i + 1}>Juz {i + 1}</option>)}
        </select>
      </div>
      <AsyncMessage status={juzs.status} error={juzs.error} onRetry={juzs.retry} loadingText="Loading Juz…" />
      {juzs.status === 'success' && !current && <p className="muted">This source has no details for Juz {juz}.</p>}
      {current && <PassageRows ranges={current.ranges} />}
    </>
  )
}

function ByPage() {
  const [text, setText] = useState('1')
  const n = parseBounded(text, 1, 604)
  const page = useAsync(() => api.page(n), [n], { enabled: n !== null })
  const go = (d) => setText(String(Math.min(604, Math.max(1, (n ?? 1) + d))))
  return (
    <>
      <div className="field">
        <label htmlFor="page-input">Page of the Madinah Mushaf (1 to 604)</label>
        <input id="page-input" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={n === null} />
      </div>
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => go(-1)} disabled={n === null || n <= 1}>Previous page</button>
        <button type="button" className="btn" onClick={() => go(1)} disabled={n === null || n >= 604}>Next page</button>
      </div>
      {n === null && <p className="muted" role="alert">Enter a page number from 1 to 604.</p>}
      {n !== null && <AsyncMessage status={page.status} error={page.error} onRetry={page.retry} loadingText="Loading page…" />}
      {n !== null && page.status === 'success' && <PassageRows ranges={page.data.ranges} />}
    </>
  )
}

function SurahList() {
  const ch = useChapters()
  const { lastPosition } = usePrefs()
  const [mode, setMode] = useState('surah')
  const [f, setF] = useState({ q: '', place: 'all', length: 'all', sort: 'mushaf' })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const shown = filterSurahs(ch.chapters, f)
  const filtering = f.q.trim() || f.place !== 'all' || f.length !== 'all' || f.sort !== 'mushaf'

  return (
    <>
      <PageHeader title="Listen & Practise" intro="Choose a Surah, Juz or page, follow the text, and listen to a reference recitation." />
      {lastPosition && (
        <section className="card">
          <h2>Continue where you left off</h2>
          <p>{lastPosition.surahName || `Surah ${lastPosition.surah}`}, verse {lastPosition.verse}</p>
          <Link className="btn btn-primary" to={`/listen/${lastPosition.surah}?v=${lastPosition.verse}`}>Continue</Link>
        </section>
      )}
      <AsyncMessage status={ch.status} error={ch.error} onRetry={ch.retry} loadingText="Loading Surahs…" />
      {ch.status === 'success' && (
        <>
          <div className="mode-tabs" role="group" aria-label="Browse by">
            {MODES.map(([key, label]) => (
              <button key={key} type="button" className="mode-tab" aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
            ))}
          </div>
          {mode === 'juz' && <ByJuz />}
          {mode === 'page' && <ByPage />}
          {mode === 'surah' && (
            <>
              <div className="field">
                <label htmlFor="surah-search">Find a Surah</label>
                <input id="surah-search" type="search" value={f.q} onChange={set('q')} placeholder="Name, meaning or number" />
              </div>
              <div className="filter-row">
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
              <p className="muted" aria-live="polite" data-testid="surah-count">
                {shown.length} of {ch.chapters.length} Surahs
                {filtering && <> &middot; <button type="button" className="link-btn" onClick={() => setF({ q: '', place: 'all', length: 'all', sort: 'mushaf' })}>Clear filters</button></>}
              </p>
              {shown.length === 0 && <p className="muted">No Surah matches these filters.</p>}
              <ul className="surah-list">
                {shown.map((c) => (
                  <li key={c.id}>
                    <Link to={`/listen/${c.id}`} className="surah-link">
                      <span className="surah-num">{c.id}</span>
                      <span className="surah-names">
                        <strong>{c.nameSimple}</strong>
                        <span className="muted">{c.versesCount} verses</span>
                      </span>
                      <span lang="ar" dir="rtl" translate="no" className="surah-arabic">{c.nameArabic}</span>
                    </Link>
                  </li>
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
  const [params] = useSearchParams()
  const chapter = ch.byId(id)
  const max = chapter?.versesCount ?? 1
  const asVerse = (k) => parseBounded(params.get(k) ?? '', 1, max)
  const rangeFrom = asVerse('from')
  const rangeTo = asVerse('to')
  const ranged = rangeFrom !== null && rangeTo !== null && rangeFrom <= rangeTo && !(rangeFrom === 1 && rangeTo === max)
  const first = ranged ? rangeFrom : 1
  const last = ranged ? rangeTo : max
  const start = Math.min(Math.max(Number(params.get('v')) || first, first), last)
  const onVerse = useCallback(
    (verse) => prefs.setLastPosition({ surah: id, surahName: chapter?.nameSimple, verse }),
    [id, chapter?.nameSimple],
  )

  if (ch.status !== 'success') {
    return <><PageHeader title="Listen & Practise" /><AsyncMessage status={ch.status} error={ch.error} onRetry={ch.retry} /></>
  }
  if (!chapter) {
    return <><PageHeader title="Surah not found" /><p><Link to="/listen">Back to all Surahs</Link></p></>
  }
  return (
    <>
      <p><Link to="/listen">&larr; All Surahs</Link></p>
      <PageHeader title={`${chapter.id}. ${chapter.nameSimple}`} intro={ranged ? `Verses ${first} to ${last} of ${chapter.versesCount}. Tap a verse to select it, then press Play.` : `${chapter.versesCount} verses. Tap a verse to select it, then press Play.`} />
      {ranged && <p><Link to={`/listen/${id}`}>Show the whole Surah</Link></p>}
      <PassageViewer surah={id} from={first} to={last} startVerse={start} onVerseChange={onVerse} />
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
