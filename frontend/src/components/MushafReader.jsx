import { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api.js'
import { useAsync } from '../hooks/useAsync.js'
import { useReciterAudio } from '../hooks/useReciterAudio.js'
import { prefs } from '../lib/prefs.js'
import { FONT_CREDIT, fontName, fontUrl } from '../lib/mushaf.js'
import AsyncMessage from './AsyncMessage.jsx'
import Attribution from './Attribution.jsx'
import MushafPage from './MushafPage.jsx'
import Player from './Player.jsx'

// Loads one page's own font from the Quran Foundation's documented font address. Resolves true when the font is usable.
const fonts = new Map()
function loadPageFont(page) {
  if (!fonts.has(page)) {
    let p
    if (typeof FontFace === 'undefined' || typeof document === 'undefined') p = Promise.resolve(false)
    else {
      const face = new FontFace(fontName(page), `url(${fontUrl(page)}) format('woff2')`, { display: 'block' })
      const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 8000))
      p = Promise.race([face.load().then((f) => { document.fonts.add(f); return true }), timeout]).catch(() => false)
    }
    fonts.set(page, p.then((ok) => { if (!ok) fonts.delete(page); return ok })) // a failure is not remembered: a later visit tries again
  }
  return fonts.get(page)
}

// A real Mushaf page with audio. `fallback` is shown when the exact page cannot be loaded (for example the account does not serve it).
export default function MushafReader({ page, selectedKey, onVerse, fallback = null }) {
  const data = useAsync(() => api.mushafPage(page), [page])
  const [font, setFont] = useState('loading') // loading | ready | failed
  const fontPage = data.data?.fontPage
  useEffect(() => {
    if (!fontPage) return undefined
    let live = true
    setFont('loading')
    loadPageFont(fontPage).then((ok) => { if (live) setFont(ok ? 'ready' : 'failed') })
    return () => { live = false }
  }, [fontPage])

  const verses = data.data?.verses
  const surahs = useMemo(() => [...new Set((verses || []).map((v) => v.surah))], [verses])
  const r = useReciterAudio(surahs)
  const [key, setKey] = useState(null)
  useEffect(() => {
    if (!verses) return
    setKey(verses.some((v) => v.verseKey === selectedKey) ? selectedKey : verses[0]?.verseKey ?? null)
  }, [verses, selectedKey])
  useEffect(() => { if (key && onVerse) onVerse(key) }, [key, onVerse])

  if (data.status === 'loading') return <AsyncMessage status="loading" loadingText={`Loading page ${page}…`} />
  if (data.status === 'error') {
    return (
      <>
        <p className="status-note" role="note" data-testid="mushaf-unavailable">
          The exact Mushaf page {page} could not be loaded right now{data.error?.status === 404 ? ' (the Qur’an service has no page layout for it with the current access)' : ''}, so the verses are shown as flowing text instead.
        </p>
        {fallback}
      </>
    )
  }

  const index = Math.max(0, verses.findIndex((v) => v.verseKey === key))
  const current = verses[index]
  const url = current ? r.urlByKey.get(current.verseKey) : null
  const audioLoading = r.reciters.status === 'loading' || r.audio.status === 'loading'
  let audioProblem = null
  if (r.reciters.status === 'error') audioProblem = <AsyncMessage status="error" error={r.reciters.error} onRetry={r.reciters.retry} />
  else if (r.audio.status === 'error') audioProblem = <AsyncMessage status="error" error={r.audio.error} onRetry={r.audio.retry} />
  let disabledReason = null
  if (audioLoading) disabledReason = 'Loading recitation…'
  else if (!audioProblem && current && !url) disabledReason = 'No audio is available for this verse.'
  const muallimGone = r.list?.featured?.find((f) => f.key === 'minshawi-muallim' && !f.available)

  return (
    <div className="mreader">
      {font === 'loading' ? <p className="muted" aria-live="polite">Loading the page font…</p> : null}
      {font === 'failed' && (
        <p className="status-note" role="note" data-testid="mushaf-font-failed">
          The page font could not be loaded, so the same lines are shown in plain Arabic text. The line breaks are still the Mushaf&rsquo;s.
        </p>
      )}
      {font !== 'loading' && (
        <MushafPage data={data.data} mode={font === 'ready' ? 'glyph' : 'text'} selectedKey={key} onSelect={setKey} />
      )}
      <div className="viewer-tools">
        {r.list && r.list.length > 0 && (
          <div className="field">
            <label htmlFor="mushaf-reciter">Reciter</label>
            <select id="mushaf-reciter" value={r.reciter?.id ?? ''} onChange={(e) => { r.setSwitched(false); prefs.set({ reciterId: Number(e.target.value) }) }}>
              {r.list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.style ? ` (${x.style})` : ''}</option>)}
              {muallimGone && <option value="" disabled>{muallimGone.name}: not yet available</option>}
            </select>
            {r.reciter?.kind === 'muallim' && <p className="muted small-print">{r.reciter.description}</p>}
          </div>
        )}
        <p className="muted small-print">Tap a verse to select it, then press Play. {FONT_CREDIT}.</p>
      </div>
      {r.usingFallback && <p className="status-note" role="note">Your saved reciter isn&rsquo;t available, so {r.reciter.name} is shown instead.</p>}
      {audioProblem}
      <Attribution reciterName={r.reciter?.name} />
      <div className="player-bar">
        <Player
          url={url || null}
          verseLabel={current ? `${current.surah}:${current.verse}` : ''}
          hasPrev={index > 0}
          hasNext={index < verses.length - 1}
          onPrev={() => setKey(verses[index - 1].verseKey)}
          onNext={() => setKey(verses[index + 1].verseKey)}
          repeat={r.settings.repeat}
          autoAdvance={r.settings.autoAdvance}
          onSettings={prefs.set}
          disabledReason={disabledReason}
        />
      </div>
    </div>
  )
}
