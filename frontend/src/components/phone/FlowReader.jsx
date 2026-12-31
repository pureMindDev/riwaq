import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import FlowPage from './FlowPage.jsx'
import { api, friendlyError } from '../../services/api.js'

// The scrolling part of the phone reader. It shows a run of Mushaf pages inside one section (a Surah, Juz, Hizb, Ruku' or a single page).
// Pages are fetched as you approach them, above and below, so the text simply continues. The page you opened at stays where it is
// when pages are added above it. It tells its parent which verse is at the top of the screen.
const FlowReader = forwardRef(function FlowReader({ order, byId, scopes, kind, range, anchor, view, selected, onTap, onPosition, bookmarks, onEnds, show, transSize, translationId, hideFn, marks }, ref) {
  const rootRef = useRef(null)
  const topRef = useRef(null)
  const botRef = useRef(null)
  const minPage = kind === 'page' ? anchor.page : range.startPage
  const maxPage = kind === 'page' ? anchor.page : 604
  const [win, setWin] = useState({ lo: anchor.page, hi: anchor.page })
  const [pages, setPages] = useState(() => new Map([[anchor.page, anchor.data]]))
  const [failed, setFailed] = useState(null)
  const [ready, setReady] = useState(false)
  const inflight = useRef(new Set())
  const pending = useRef(null)
  const vis = useRef({ top: false, bottom: false })
  const target = useRef(0) // a page the player is heading for: keep adding pages until it is there

  const fetchPage = useCallback((n) => {
    if (inflight.current.has(n)) return
    inflight.current.add(n)
    api.readerPage(n).then(
      (d) => { setPages((m) => (m.has(n) ? m : new Map(m).set(n, d))); setFailed((f) => (f?.n === n ? null : f)) },
      (e) => setFailed({ n, message: friendlyError(e) }),
    ).finally(() => inflight.current.delete(n))
  }, [])

  // Translation text and Tajweed colours for the loaded pages (fetched per page, never stored). Rows show "Loading…" until they arrive.
  const wantTr = show?.translation && translationId ? translationId : null
  const wantTj = Boolean(show?.tajweed)
  const [content, setContent] = useState({ key: '', byKey: new Map(), done: new Set(), failed: false })
  const ckey = `${wantTr || ''}|${wantTj ? 1 : 0}`
  const cinflight = useRef(new Set())
  useEffect(() => {
    if (!wantTr && !wantTj) return
    for (let n = win.lo; n <= win.hi; n++) {
      const id = `${ckey}:${n}`
      if (!pages.has(n) || cinflight.current.has(id) || (content.key === ckey && content.done.has(n))) continue
      cinflight.current.add(id)
      api.readerContent(n, { translation: wantTr, tajweed: wantTj }).then(
        (d) => setContent((c) => { const base = c.key === ckey ? c : { key: ckey, byKey: new Map(), done: new Set(), failed: false }; const byKey = new Map(base.byKey); for (const v of d.verses) byKey.set(v.verseKey, v); return { ...base, byKey, done: new Set(base.done).add(n) } }),
        () => setContent((c) => ({ ...(c.key === ckey ? c : { key: ckey, byKey: new Map(), done: new Set() }), failed: true })),
      ).finally(() => cinflight.current.delete(id))
    }
  }, [win, pages, ckey, wantTr, wantTj, content.key, content.done])
  const contentNow = content.key === ckey ? content : { byKey: new Map(), done: new Set(), failed: false }

  const last = pages.get(win.hi)
  const endReached = kind === 'page' || win.hi >= 604 || Boolean(last && range.to && order.compare(last.verses.at(-1).verseKey, range.to) >= 0)
  const startReached = win.lo <= minPage

  // always have the page just above and just below ready
  useEffect(() => {
    for (const n of [win.lo - 1, win.hi + 1]) if (n >= minPage && n <= maxPage && !pages.has(n) && !(n > win.hi && endReached)) fetchPage(n)
  }, [win, pages, minPage, maxPage, endReached, fetchPage])

  const st = useRef({})
  st.current = { win, pages, endReached, startReached, ready }
  const tryGrow = useCallback(() => {
    const s = st.current
    if (!s.ready) return
    if ((vis.current.bottom || target.current > s.win.hi) && !s.endReached && s.pages.has(s.win.hi + 1)) setWin((w) => ({ ...w, hi: w.hi + 1 }))
    if (vis.current.top && !s.startReached && s.pages.has(s.win.lo - 1)) {
      pending.current = { h: document.documentElement.scrollHeight, y: window.scrollY }
      setWin((w) => ({ ...w, lo: w.lo - 1 }))
    }
  }, [])
  useEffect(() => { tryGrow() }, [win, pages, ready, tryGrow])
  // keep the view steady when a page is added above
  useLayoutEffect(() => {
    const p = pending.current
    if (!p) return
    pending.current = null
    window.scrollTo(0, p.y + (document.documentElement.scrollHeight - p.h))
  }, [win.lo])

  // first placement: put the verse that was asked for at the top
  useEffect(() => {
    let dead = false
    const go = () => {
      if (dead) return
      const root = rootRef.current
      const first = anchor.key?.endsWith(':1') ? root?.querySelector(`[data-surah-head="${anchor.key.split(':')[0]}"]`) : null // show the Surah's heading, not just its first verse
      const el = first || (anchor.key && root?.querySelector(`[data-verse="${anchor.key}"]`)) || root?.querySelector(`[data-page="${anchor.page}"]`)
      if (el && anchor.key) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0)
      setReady(true)
    }
    const fonts = document.fonts?.ready
    if (fonts) Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]).then(() => requestAnimationFrame(go))
    else requestAnimationFrame(go)
    return () => { dead = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // load more when the top or the bottom comes near
  useEffect(() => {
    if (!ready) return undefined
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) vis.current[e.target === topRef.current ? 'top' : 'bottom'] = e.isIntersecting
      tryGrow()
    }, { rootMargin: '700px 0px 700px 0px' })
    if (topRef.current) io.observe(topRef.current)
    if (botRef.current) io.observe(botRef.current)
    return () => io.disconnect()
  }, [ready, tryGrow])

  // which verse is at the top of the screen
  const pageOf = useMemo(() => { const m = new Map(); for (const [n, d] of pages) for (const v of d.verses) m.set(v.verseKey, { page: n, v }); return m }, [pages])
  const pageOfRef = useRef(pageOf); pageOfRef.current = pageOf
  useEffect(() => {
    if (!ready) return undefined
    const inBand = new Set()
    let timer = 0
    const report = () => {
      let best = null
      for (const k of inBand) if (!best || order.compare(k, best) < 0) best = k
      const hit = best && pageOfRef.current.get(best)
      if (hit) onPosition({ key: best, page: hit.page, surah: hit.v.surah, verse: hit.v.verse, juz: hit.v.juz, hizb: hit.v.hizb, ruku: hit.v.ruku })
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { const k = e.target.getAttribute('data-verse'); if (e.isIntersecting) inBand.add(k); else inBand.delete(k) }
      clearTimeout(timer); timer = setTimeout(report, 160)
    }, { rootMargin: '-96px 0px -65% 0px' })
    rootRef.current?.querySelectorAll('[data-verse]').forEach((el) => io.observe(el))
    return () => { clearTimeout(timer); io.disconnect() }
  }, [ready, pages, win, view, order, onPosition])

  useImperativeHandle(ref, () => ({
    getVerse: (key) => pageOfRef.current.get(key)?.v || null,
    // is this verse on screen to scroll to? (it may be in a page not loaded yet)
    scrollToVerse: (key) => {
      const el = rootRef.current?.querySelector(`[data-verse="${key}"]`)
      if (!el) return false
      const r = el.getBoundingClientRect()
      if (r.top < 120 || r.bottom > window.innerHeight - 170) el.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      return true
    },
    loadedPages: () => [...st.current.pages.keys()],
    extendTo: (n) => { target.current = Math.min(n, maxPage); for (let p = st.current.win.hi + 1; p <= target.current; p++) fetchPage(p); tryGrow() },
    firstPageLoaded: () => anchor.data,
  }), [fetchPage, maxPage, tryGrow, anchor.data])

  const list = []
  for (let n = win.lo; n <= win.hi; n++) { const d = pages.get(n); if (d) list.push(d) }
  return (
    <div ref={rootRef} className="fl" data-view={view} data-testid="flow" data-ready={ready ? '1' : undefined}>
      <div ref={topRef} className="fl-sentinel" aria-hidden="true" />
      {startReached && onEnds.prev}
      {list.map((d) => (
        <FlowPage key={d.page} data={d} range={range} order={order} byId={byId} view={view} selected={selected} onTap={onTap} bookmarks={bookmarks} show={show} transSize={transSize} content={contentNow} wantTr={Boolean(wantTr)} hideFn={hideFn} marks={marks} />
      ))}
      {failed && (
        <div className="error-box" role="alert"><p>{failed.message}</p><button type="button" className="btn btn-secondary" onClick={() => { const n = failed.n; setFailed(null); fetchPage(n) }}>Try again</button></div>
      )}
      {!failed && !endReached && <p className="muted fl-more" role="status">Loading more…</p>}
      <div ref={botRef} className="fl-sentinel" aria-hidden="true" />
      {endReached && onEnds.next}
    </div>
  )
})
export default FlowReader
