import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AsyncMessage from '../components/AsyncMessage.jsx'
import { Icon } from '../components/Icons.jsx'
import { usePrefs } from '../hooks/usePrefs.js'
import { useReaderIndex } from '../hooks/useReaderIndex.js'
import { prefs } from '../lib/prefs.js'
import { filterSurahs } from '../lib/surahFilter.js'
import { QUICK_LINKS } from '../lib/quickLinks.js'

// The Qur'an index for phones: find a place by Surah, Page, Juz, Hizb or Ruku', pick up where you left off, or open a saved verse.
const TABS = [['surah', 'Surah'], ['page', 'Page'], ['juz', 'Juz'], ['hizb', 'Hizb'], ['ruku', 'Ruku’'], ['saved', 'Saved'], ['review', 'Review']]
const PLACE_WORD = { makkah: 'Makki', madinah: 'Madani' }
const open = (page, key, by) => `/listen/page/${page}?v=${key}${by ? `&by=${by}` : ''}`
const verseLink = (key) => { const [s, v] = key.split(':'); return `/listen/${s}?from=${v}` } // finds the page for us

function Index({ index }) {
  const settings = usePrefs()
  const [tab, setTab] = useState('surah')
  const [q, setQ] = useState('')
  const name = (id) => index.surahs[id - 1]?.nameSimple || `Surah ${id}`
  const typed = useMemo(() => {
    const m = /^\s*(\d{1,3})\s*[:.]\s*(\d{1,3})\s*$/.exec(q)
    const s = m && Number(m[1])
    return m && s >= 1 && s <= 114 && Number(m[2]) >= 1 && Number(m[2]) <= index.surahs[s - 1].versesCount ? `${s}:${Number(m[2])}` : null
  }, [q, index])
  const found = useMemo(() => filterSurahs(index.surahs, { q }), [index, q])
  const searching = q.trim() !== ''
  // Surahs that begin on a page, and the Juz of a page: the Madinah Mushaf starts every Juz at the top of a page
  const startsOn = useMemo(() => { const m = new Map(); for (const s of index.surahs) m.set(s.startPage, [...(m.get(s.startPage) || []), s]); return m }, [index])
  const juzOfPage = (n) => { let j = 1; for (const x of index.juzs) if (x.startPage <= n) j = x.juz; return j }
  const recent = settings.recent.length ? settings.recent : (settings.lastPosition?.page ? [{ ...settings.lastPosition }] : [])

  const surahRow = (s) => (
    <li key={s.id}>
      <Link className="mq-row" to={open(s.startPage, `${s.id}:1`, 'surah')} data-surah={s.id}>
        <span className="mq-num">{s.id}</span>
        <span className="mq-main"><strong>{s.nameSimple}</strong><small>{[s.translatedName, PLACE_WORD[s.revelationPlace], `${s.versesCount} verses`].filter(Boolean).join(' · ')}</small></span>
        <span className="mq-ar" lang="ar" dir="rtl">{s.nameArabic}</span>
      </Link>
    </li>
  )
  const simple = (id, to, title, sub) => (
    <li key={id}><Link className="mq-row" to={to}><span className="mq-num">{id}</span><span className="mq-main"><strong>{title}</strong><small>{sub}</small></span></Link></li>
  )

  return (
    <div className="mq" data-testid="quran-index">
      <h1 className="mq-title">Qur’an</h1>
      <div className="mq-search">
        <Icon name="search" size={18} />
        <input type="search" aria-label="Search Surah, meaning, number or verse (like 2:255)" placeholder="Search Surah, meaning or 2:255" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {searching ? (
        <section aria-label="Search results">
          {typed && <Link className="btn btn-primary mq-typed" to={verseLink(typed)} data-testid="mq-typed">Go to ayah {typed}</Link>}
          <p className="mq-count" aria-live="polite">{found.length} of 114 Surahs</p>
          {found.length === 0 && !typed && <p className="muted">No Surah matches.</p>}
          <ul className="mq-list">{found.map(surahRow)}</ul>
        </section>
      ) : (
        <>
          {recent.length > 0 && (
            <section aria-labelledby="mq-recent"><h2 id="mq-recent" className="mq-h">Last read</h2>
              <ul className="mq-chips" data-testid="mq-recent">
                {recent.map((r) => <li key={r.surah}><Link className="mq-chip" to={open(r.page, `${r.surah}:${r.verse}`)}>{r.surahName || name(r.surah)} {r.surah}:{r.verse}</Link></li>)}
              </ul>
            </section>
          )}
          <section aria-labelledby="mq-quick"><h2 id="mq-quick" className="mq-h">Quick links</h2>
            <ul className="mq-chips">{QUICK_LINKS.map((l) => <li key={l.key}><Link className="mq-chip" to={verseLink(l.key)}>{l.label}</Link></li>)}</ul>
          </section>

          <div className="mq-tabs" role="tablist" aria-label="Browse by">
            {TABS.map(([k, label]) => (k !== 'ruku' || index.rukus?.length) && (
              <button key={k} type="button" role="tab" id={`mq-tab-${k}`} aria-selected={tab === k} aria-controls="mq-panel" className="mq-tab" onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
          <div id="mq-panel" role="tabpanel" aria-labelledby={`mq-tab-${tab}`}>
            {tab === 'surah' && <ul className="mq-list">{index.surahs.map(surahRow)}</ul>}
            {tab === 'page' && <ul className="mq-list">{Array.from({ length: index.pages }, (_, i) => i + 1).map((n) => {
              const here = startsOn.get(n)
              return simple(n, open(n, '', 'page').replace('?v=&', '?'), `Page ${n}`, [`Juz ${juzOfPage(n)}`, here ? `${here.map((s) => s.nameSimple).join(', ')} begins` : null].filter(Boolean).join(' · '))
            })}</ul>}
            {tab === 'juz' && <ul className="mq-list">{index.juzs.map((j) => simple(j.juz, open(j.startPage, `${j.surah}:${j.verse}`, 'juz'), `Juz ${j.juz}`, `${name(j.surah)} ${j.surah}:${j.verse} · page ${j.startPage}`))}</ul>}
            {tab === 'hizb' && <ul className="mq-list">{index.hizbs.map((h) => simple(h.hizb, open(h.startPage, `${h.surah}:${h.verse}`, 'hizb'), `Hizb ${h.hizb}`, `${name(h.surah)} ${h.surah}:${h.verse} · page ${h.startPage}`))}</ul>}
            {tab === 'ruku' && <ul className="mq-list">{(index.rukus || []).map((r) => simple(r.ruku, open(r.startPage, `${r.surah}:${r.verse}`, 'ruku'), `Ruku’ ${r.ruku}`, `${name(r.surah)} ${r.surah}:${r.verse} · page ${r.startPage}`))}</ul>}
            {tab === 'review' && (settings.weak.length === 0
              ? <p className="muted mq-empty" data-testid="mq-empty-review">Nothing to review. In the reader, tap “Test me”, recite some verses from memory, and any verse with a mistake is listed here.</p>
              : <ul className="mq-list" data-testid="mq-review">{settings.weak.map((b) => {
                const [s, v] = b.key.split(':').map(Number)
                return (
                  <li key={b.key} className="mq-saved">
                    <Link className="mq-row" to={verseLink(b.key)}><span className="mq-num">{s}</span><span className="mq-main"><strong>{name(s)} {s}:{v}</strong><small>Needs another try</small></span></Link>
                    <button type="button" className="mq-remove" aria-label={`Remove ${name(s)} ${s}:${v} from review`} onClick={() => prefs.clearWeak(b.key)}>&times;</button>
                  </li>
                )
              })}</ul>)}
            {tab === 'saved' && (settings.bookmarks.length === 0
              ? <p className="muted mq-empty" data-testid="mq-empty-saved">No saved verses yet. While reading, tap a verse and choose “Save verse”. Saved verses stay on this device.</p>
              : <ul className="mq-list" data-testid="mq-saved">{settings.bookmarks.map((b) => {
                const [s, v] = b.key.split(':').map(Number)
                return (
                  <li key={b.key} className="mq-saved">
                    <Link className="mq-row" to={verseLink(b.key)}><span className="mq-num">{s}</span><span className="mq-main"><strong>{name(s)} {s}:{v}</strong><small>Saved verse</small></span></Link>
                    <button type="button" className="mq-remove" aria-label={`Remove ${name(s)} ${s}:${v} from saved`} onClick={() => prefs.toggleBookmark(b.key)}>&times;</button>
                  </li>
                )
              })}</ul>)}
          </div>
        </>
      )}
    </div>
  )
}

export default function Quran() {
  const index = useReaderIndex()
  if (index.status !== 'success') return <AsyncMessage status={index.status} error={index.error} onRetry={index.retry} loadingText="Opening the Qur’an…" />
  return <Index index={index.data} />
}
