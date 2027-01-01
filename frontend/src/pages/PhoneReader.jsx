import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AsyncMessage from '../components/AsyncMessage.jsx'
import Navigator from '../components/Navigator.jsx'
import FlowReader from '../components/phone/FlowReader.jsx'
import MiniPlayer from '../components/phone/MiniPlayer.jsx'
import AudioSheet from '../components/phone/AudioSheet.jsx'
import ReciterSheet from '../components/phone/ReciterSheet.jsx'
import SettingsSheet from '../components/phone/SettingsSheet.jsx'
import TafsirSheet from '../components/phone/TafsirSheet.jsx'
import MemoryBar from '../components/phone/MemoryBar.jsx'
import MemorySheet from '../components/phone/MemorySheet.jsx'
import VerseActions from '../components/phone/VerseActions.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { useAudioUrls } from '../hooks/useAudioUrls.js'
import { useAutoScroll, AUTO_SPEEDS } from '../hooks/useAutoScroll.js'
import { usePrefs } from '../hooks/usePrefs.js'
import { useLiveRecorder } from '../hooks/useLiveRecorder.js'
import { useReaderResources } from '../hooks/useReaderResources.js'
import { useReciters } from '../hooks/useReciters.js'
import { useVersePlayer } from '../hooks/useVersePlayer.js'
import { api, friendlyError } from '../services/api.js'
import { createOrder } from '../lib/reader.js'
import { createScopes, SCOPE_KINDS } from '../lib/scopes.js'
import { READER_THEMES, SCOPES, prefs } from '../lib/prefs.js'

const CONSENT_KEY = 'riwaq:muallim-consent'
const readConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } }
const link = (page, key, by) => `/listen/page/${page}?${key ? `v=${key}&` : ''}by=${by}`
const kindLabel = (k) => SCOPE_KINDS.find((x) => x.key === k)?.label || k

// The reader on phones and tablets: one continuous scroll, a title that opens "Contents", a bottom bar, and the audio player.
// (Wide screens keep the Mushaf-page reader in pages/Reader.jsx.)
export default function PhoneReader({ page, index }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const settings = usePrefs()
  const order = useMemo(() => createOrder(index.surahs), [index])
  const byId = useCallback((id) => index.surahs[id - 1] || null, [index])
  const scopes = useMemo(() => createScopes(index, order), [index, order])

  const asked = params.get('by')
  const kind = SCOPES.includes(asked) && scopes.available(asked) ? asked : scopes.available(settings.scope) ? settings.scope : 'surah'
  useEffect(() => { if (kind !== settings.scope) prefs.set({ scope: kind }) }, [kind, settings.scope])

  const pageData = useAsync(() => api.readerPage(page), [page])
  const data = pageData.data?.page === page ? pageData.data : null
  const flow = useRef(null)

  // ---- where the learner is
  const [tapped, setTapped] = useState(null)
  const [pos, setPos] = useState(null)
  const savePos = useRef(0)
  const onPosition = useCallback((p) => {
    setPos(p)
    try {
      history.replaceState(history.state, '', `/listen/page/${p.page}?v=${p.key}&by=${new URLSearchParams(location.search).get('by') || ''}`)
    } catch { /* ignore */ }
    clearTimeout(savePos.current)
    savePos.current = setTimeout(() => {
      const name = byId(p.surah)?.nameSimple
      prefs.setLastPosition({ surah: p.surah, surahName: name, verse: p.verse, page: p.page })
      prefs.addRecent({ surah: p.surah, verse: p.verse, page: p.page, surahName: name })
    }, 1200)
  }, [byId])
  useEffect(() => () => clearTimeout(savePos.current), [])

  const anchor = useMemo(() => {
    if (!data) return null
    const want = order.parse(params.get('v'))?.key
    const key = want && data.verses.some((v) => v.verseKey === want) ? want : data.verses[0].verseKey
    const unit = scopes.unitOf(kind, key, page)
    const range = scopes.range(kind, unit)
    return { page, key, data, unit, range }
    // the URL changes by itself as the learner scrolls; only an actual move to another page or section makes a new anchor
  }, [data, kind, page]) // eslint-disable-line react-hooks/exhaustive-deps
  const shownPos = pos || (anchor ? (() => { const v = anchor.data.verses.find((x) => x.verseKey === anchor.key); return { key: v.verseKey, page, surah: v.surah, verse: v.verse, juz: v.juz, hizb: v.hizb, ruku: v.ruku } })() : null)

  // ---- audio
  const reciters = useReciters()
  const urls = useAudioUrls(reciters.reciter?.id)
  const audioRef = useRef(null)
  const [playRange, setPlayRange] = useState(null) // {from,to,stop?}
  const audioSettings = useMemo(() => ({ ...settings.audio, stopAfterRange: playRange?.stop ? true : settings.audio.stopAfterRange }), [settings.audio, playRange])
  const followTimer = useRef(0)
  const anchorRef = useRef(null); anchorRef.current = anchor
  const kindRef = useRef(kind); kindRef.current = kind
  const settingsRef = useRef(settings); settingsRef.current = settings

  // keep the verse being played on screen; if it is in a page that is not loaded, load towards it; past the end of the section, move on
  const follow = useCallback((key) => {
    clearInterval(followTimer.current)
    if (!settingsRef.current.audio.scroll) return
    const a = anchorRef.current
    if (!a) return
    let tries = 0
    const attempt = () => {
      if (flow.current?.scrollToVerse(key)) { clearInterval(followTimer.current); return true }
      const r = a.range
      if (r && r.from !== null && order.compare(key, r.to) > 0 || a.range?.kind === 'page') {
        clearInterval(followTimer.current)
        const { surah, verse } = order.parse(key)
        api.readerLocate(surah, verse).then((l) => navigate(link(l.page, key, kindRef.current), { replace: true }), () => {})
        return true
      }
      const loaded = flow.current?.loadedPages() || []
      if (loaded.length) flow.current.extendTo(Math.max(...loaded) + 1)
      return false
    }
    if (attempt()) return
    followTimer.current = setInterval(() => { tries += 1; if (tries > 24 || attempt()) clearInterval(followTimer.current) }, 300)
  }, [order, navigate])
  useEffect(() => () => clearInterval(followTimer.current), [])

  const player = useVersePlayer({
    audioRef, order, ensure: urls.ensure, urlFor: urls.urlFor, settings: audioSettings, range: playRange,
    onMove: (k) => { setTapped(null); follow(k) },
    onLeaveRange: () => setPlayRange(null),
    onFail: () => reciters.failOver(),
  })
  const selected = player.key || tapped

  // ---- sheets and small state
  const [contents, setContents] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [audioOpen, setAudioOpen] = useState(false)
  const [reciterOpen, setReciterOpen] = useState(false)
  const [actionKey, setActionKey] = useState(null)
  const [tafsirKey, setTafsirKey] = useState(null)
  const resources = useReaderResources(settingsOpen || settings.show.translation || settings.show.tafsir)
  const [note, setNote] = useState('')
  const [draft, setDraft] = useState(null)
  const [auto, setAuto] = useState(false)
  const stopAuto = useCallback(() => setAuto(false), [])
  useAutoScroll(auto, settings.autoScrollSpeed, stopAuto)

  const here = selected || shownPos?.key
  // ---- recite from memory: the text of the chosen verses is hidden, you recite, the AI checker marks each word
  const [memOpen, setMemOpen] = useState(false)
  const [memDraft, setMemDraft] = useState(null)
  const [memory, setMemory] = useState(null)
  const [canCheck, setCanCheck] = useState(false)
  const [consent, setConsentState] = useState(readConsent)
  const setConsent = (v) => { setConsentState(v); try { localStorage.setItem(CONSENT_KEY, v ? '1' : '0') } catch { /* ignore */ } }
  const memRef = useRef(null); memRef.current = memory
  const cancelled = useRef(false)
  const runCheck = async (blob) => {
    const m = memRef.current
    if (!m) return
    setMemory({ ...m, phase: 'checking' })
    try {
      const a = order.parse(m.from), b = order.parse(m.to)
      const data = await api.analyze(blob, a.surah, a.verse, b.verse)
      const r = data.result
      if (data.feedback?.verdict === 'unclear' || r?.mode !== 'ai' || !r.words?.length) {
        return setMemory({ ...m, phase: 'error', message: data.feedback?.headline || 'I could not hear you clearly. Try again, a little closer to the microphone.' })
      }
      const marks = new Map()
      for (const w of r.words) { const k = `${a.surah}:${w.aya}`; if (!marks.has(k)) marks.set(k, []); marks.get(k).push(w.status) }
      const weak = [], clean = []
      for (const [k, st] of marks) (st.every((x) => x === 'ok') ? clean : weak).push(k)
      prefs.recordMemory({ weak, clean })
      const total = r.words.length, right = r.words.filter((w) => w.status === 'ok').length
      setMemory({ ...m, phase: 'done', marks, weak, right, total })
    } catch (e) {
      setMemory({ ...m, phase: 'error', message: friendlyError(e) })
    }
  }
  const rec = useLiveRecorder({ onRecorded: (b) => { if (!cancelled.current) runCheck(b) } })
  // While the learner recites, the recording so far is sent every few seconds (one request at a time) and the words reached are marked at once.
  const livePhase = memory?.phase, liveFrom = memory?.from, liveTo = memory?.to
  useEffect(() => {
    if (livePhase !== 'recording') return undefined
    let stopped = false, busy = false, lastKey = null
    const startedAt = Date.now()
    const a = order.parse(liveFrom), b = order.parse(liveTo)
    const tick = async () => {
      if (stopped || busy || Date.now() - startedAt > 85000) return // past about a minute and a half the full check on Stop takes over
      const blob = rec.snapshot()
      if (!blob || blob.size < 6000) return
      busy = true
      try {
        const d = await api.live(blob, a.surah, a.verse, b.verse)
        const words = d.result?.mode === 'ai' ? d.result.words : null
        if (stopped || !words?.length) return
        let lastReached = -1
        words.forEach((w, i) => { if (w.status !== 'not_reached') lastReached = i })
        const marks = new Map()
        words.forEach((w, i) => { const k = `${a.surah}:${w.aya}`; if (!marks.has(k)) marks.set(k, []); marks.get(k).push(i === lastReached && w.status === 'ok' ? 'pending' : w.status) })
        marks.live = true
        setMemory((m) => (m && m.phase === 'recording' ? { ...m, marks } : m))
        const reachedKey = lastReached >= 0 ? `${a.surah}:${words[lastReached].aya}` : null
        if (reachedKey && reachedKey !== lastKey) { lastKey = reachedKey; flow.current?.scrollToVerse(reachedKey) }
      } catch { /* a missed tick is fine: the next one (or the full check on Stop) follows */ } finally { busy = false }
    }
    const t = setInterval(tick, 2500)
    return () => { stopped = true; clearInterval(t) }
  }, [livePhase, liveFrom, liveTo, order]) // eslint-disable-line react-hooks/exhaustive-deps
  const openMemory = () => {
    const k = here
    if (!k) return
    const { surah, verse } = order.parse(k)
    const count = byId(surah)?.versesCount || verse
    setMemDraft({ from: verse, to: Math.min(count, verse + 4) })
    setMemOpen(true)
  }
  const startMemory = () => {
    const surahId = order.parse(here).surah
    const from = `${surahId}:${memDraft.from}`, to = `${surahId}:${memDraft.to}`
    player.stop(); setPlayRange(null); setAuto(false)
    setMemOpen(false)
    setMemory({ from, to, phase: 'ready' })
    api.status().then((st) => setCanCheck(st?.recitation?.available === true), () => setCanCheck(false))
    setTimeout(() => flow.current?.scrollToVerse(from), 50)
  }
  const stopMemory = () => { cancelled.current = true; rec.stop(); setMemory(null) }
  const recordMemory = async () => { cancelled.current = false; setMemory((m) => ({ ...m, phase: 'recording' })); const ok = await rec.start(); if (ok === false) setMemory((m) => ({ ...m, phase: 'error', message: 'The microphone could not be started.' })) }
  const hideFn = useMemo(() => (memory && memory.phase !== 'done' && !memory.marks ? (k) => order.compare(k, memory.from) >= 0 && order.compare(k, memory.to) <= 0 : null), [memory?.from, memory?.to, memory?.phase, Boolean(memory?.marks), order]) // eslint-disable-line react-hooks/exhaustive-deps

  const scopeEnd = useCallback(() => {
    const a = anchorRef.current
    if (a?.range?.to) return a.range.to
    const vs = a?.data.verses
    return vs ? vs[vs.length - 1].verseKey : null
  }, [])
  const openAudio = (from, to) => {
    const f = from || here
    const end = to || scopeEnd() || f
    setDraft({ from: f, to: order.compare(end, f) < 0 ? f : end })
    setAudioOpen(true)
  }

  const goUnit = (k, id) => {
    const r = scopes.range(k, id)
    if (r) navigate(link(r.startPage, r.from, k))
  }
  const go = (p, key) => { setContents(false); navigate(link(p, key, kind)) }
  const jump = (key) => {
    setContents(false)
    const { surah, verse } = order.parse(key)
    api.readerLocate(surah, verse).then((l) => navigate(link(l.page, key, kind)), () => {})
  }
  const changeScope = (k) => {
    setSettingsOpen(false)
    prefs.set({ scope: k })
    const p = shownPos
    if (p) navigate(link(p.page, p.key, k), { replace: true })
  }

  const bookmarks = useMemo(() => settings.bookmarks.map((b) => b.key), [settings.bookmarks])
  const saved = here ? bookmarks.includes(here) : false

  const onTap = useCallback((key) => { setTapped(key); setNote(''); setActionKey(key) }, [])

  const verseText = (key) => {
    const v = flow.current?.getVerse(key)
    if (!v) return ''
    return `${v.text} ﴿${v.verse}﴾\n— ${byId(v.surah)?.nameSimple} ${key}`
  }
  const copy = async () => {
    const t = verseText(actionKey)
    try { await navigator.clipboard.writeText(t); setNote('Copied.') } catch { setNote('Could not copy. Select and copy the text instead.') }
  }
  const share = () => { navigator.share?.({ text: verseText(actionKey) }).catch(() => {}) }

  // lock screen controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !player.key) return undefined
    const name = byId(order.parse(player.key).surah)?.nameSimple
    try { navigator.mediaSession.metadata = new window.MediaMetadata({ title: `${name} ${player.key}`, artist: reciters.reciter?.name || '', album: 'Riwaq' }) } catch { /* ignore */ }
    navigator.mediaSession.setActionHandler('play', () => player.toggle())
    navigator.mediaSession.setActionHandler('pause', () => player.toggle())
    navigator.mediaSession.setActionHandler('previoustrack', () => player.step(-1))
    navigator.mediaSession.setActionHandler('nexttrack', () => player.step(1))
    return () => { for (const a of ['play', 'pause', 'previoustrack', 'nexttrack']) navigator.mediaSession.setActionHandler(a, null) }
  }, [player.key, reciters.reciter]) // eslint-disable-line react-hooks/exhaustive-deps

  const theme = READER_THEMES.includes(settings.readerTheme) ? settings.readerTheme : 'emerald'
  const surah = shownPos ? byId(shownPos.surah) : null
  const playing = player.key ? byId(order.parse(player.key).surah)?.nameSimple : ''
  const playStatus = player.failed ? 'This verse’s audio could not be played. Try again or pick another reciter.' : player.waiting ? 'Your turn… waiting' : player.loading ? 'Loading…' : null

  const edge = (dir) => {
    if (!anchor) return null
    const r = anchor.range
    const n = scopes.neighbour(kind, r.id, dir)
    if (!n) return dir > 0 ? <p className="muted fl-edge">End of the Qur’an</p> : <p className="muted fl-edge">Start of the Qur’an</p>
    return (
      <div className="fl-edge">
        <button type="button" className="btn btn-secondary" onClick={() => goUnit(kind, n)} data-testid={dir > 0 ? 'fl-next-unit' : 'fl-prev-unit'}>{dir > 0 ? 'Next' : 'Previous'} {kindLabel(kind)} ({n}) {dir > 0 ? '›' : '‹'}</button>
      </div>
    )
  }

  return (
    <>
      <div className="rd pr" data-theme={theme} style={{ "--ar-size": `${settings.arabicSize}px` }} data-testid="phone-reader" data-audio={player.key ? '1' : undefined}>
        <header className="pr-head">
          <div className="pr-top">
            <Link to="/quran" className="pr-ic pr-back" aria-label="Back to the Qur’an index"><span aria-hidden="true">&lsaquo;</span></Link>
            <button type="button" className="pr-title" onClick={() => setContents(true)} aria-haspopup="dialog" data-testid="rd-title">
              <strong>{surah?.nameSimple || 'Qur’an'} <span aria-hidden="true">&#9662;</span></strong>
              <small>{surah ? <>{surah.versesCount} verses · <bdi lang="ar">{surah.nameArabic}</bdi></> : ''}</small>
            </button>
            <button type="button" className="pr-ic" aria-label="Reading settings" onClick={() => setSettingsOpen(true)} data-testid="rd-settings">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
            </button>
          </div>
          {shownPos && (
            <p className="pr-where" data-testid="rd-position" aria-live="off">
              <span>Juz {shownPos.juz}</span><span>Hizb {shownPos.hizb}</span><span>Page {shownPos.page}</span>{shownPos.ruku ? <span>Ruku’ {shownPos.ruku}</span> : null}
            </p>
          )}
        </header>

        {pageData.status === 'error' && <AsyncMessage status="error" error={pageData.error} onRetry={pageData.retry} />}
        {!anchor && pageData.status !== 'error' && <AsyncMessage status="loading" loadingText="Opening the Mushaf…" />}
        {anchor && (
          <FlowReader
            key={`${kind}|${anchor.unit}|${anchor.key}|${anchor.page}`}
            ref={flow} order={order} byId={byId} scopes={scopes} kind={kind} range={anchor.range}
            anchor={{ page: anchor.page, key: anchor.key, data: anchor.data }}
            view={settings.show.translation && settings.translationId && settings.phoneView === 'flow' ? 'list' : settings.phoneView} show={settings.show} transSize={settings.transSize} translationId={settings.translationId} hideFn={hideFn} marks={memory?.marks} selected={selected} onTap={onTap} onPosition={onPosition} bookmarks={bookmarks}
            onEnds={{ prev: edge(-1), next: edge(1) }}
          />
        )}

        <audio ref={audioRef} preload="none" />
        {player.key && !memory && (
          <MiniPlayer
            label={`${playing} ${player.key}`} reciter={reciters.reciter?.name} status={playStatus} playing={player.playing}
            range={playRange && playRange.from !== playRange.to ? playRange : null}
            onToggle={() => player.toggle()} onPrev={() => player.step(-1)} onNext={() => player.step(1)} onStop={() => { player.stop(); setPlayRange(null) }}
            onOpen={() => openAudio(playRange?.from || player.key, playRange?.to)} time={{ t: player.t, d: player.d }} onSeek={player.seek}
            hasPrev={order.step(player.key, -1) !== null} hasNext={order.step(player.key, 1) !== null}
          />
        )}

        {memory && <MemoryBar memory={memory} label={`${byId(order.parse(memory.from).surah)?.nameSimple} ${memory.from}–${order.parse(memory.to).verse}`} consent={consent} onConsent={setConsent} canCheck={canCheck} onRecord={recordMemory} onStop={() => rec.stop()} onCancel={stopMemory} onAgain={() => setMemory({ from: memory.from, to: memory.to, phase: 'ready' })} onDone={stopMemory} />}
        {auto && (
          <div className="pr-auto" role="group" aria-label="Auto-scroll speed" data-testid="rd-auto-speed">
            <button type="button" className="pr-ic" aria-label="Slower" disabled={settings.autoScrollSpeed <= 1} onClick={() => prefs.set({ autoScrollSpeed: settings.autoScrollSpeed - 1 })}>&minus;</button>
            <span>Speed {settings.autoScrollSpeed} of {AUTO_SPEEDS.length - 1}</span>
            <button type="button" className="pr-ic" aria-label="Faster" disabled={settings.autoScrollSpeed >= AUTO_SPEEDS.length - 1} onClick={() => prefs.set({ autoScrollSpeed: settings.autoScrollSpeed + 1 })}>+</button>
            <button type="button" className="pr-ic" aria-label="Stop auto-scroll" onClick={stopAuto}>&times;</button>
          </div>
        )}

        <nav className="pr-bar" aria-label="Reader tools">
          <button type="button" className="pr-tool" onClick={() => setContents(true)} data-testid="rd-contents"><span aria-hidden="true">☰</span>Contents</button>
          <button type="button" className="pr-tool" aria-pressed={auto} onClick={() => setAuto((a) => !a)} data-testid="rd-auto"><span aria-hidden="true">⇩</span>Auto-scroll</button>
          <button type="button" className="pr-tool" onClick={() => openAudio()} data-testid="rd-audio"><span aria-hidden="true">▶</span>Play audio</button>
          <button type="button" className="pr-tool" onClick={openMemory} disabled={!here || Boolean(memory)} data-testid="rd-memory"><span aria-hidden="true">◐</span>Test me</button>
          <button type="button" className="pr-tool" aria-pressed={saved} disabled={!here} onClick={() => here && prefs.toggleBookmark(here)} data-testid="rd-save"><span aria-hidden="true">{saved ? '★' : '☆'}</span>{saved ? 'Saved' : 'Save verse'}</button>
        </nav>
      </div>

      {contents && <Navigator index={index} page={shownPos?.page || page} here={shownPos} initialQuery="" onGo={go} onJump={jump} onClose={() => setContents(false)} />}
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} scopes={scopes} onScope={changeScope} resources={resources} />
      <TafsirSheet open={Boolean(tafsirKey)} onClose={() => setTafsirKey(null)} verseKey={tafsirKey} tafsirId={settings.tafsirId} surahName={tafsirKey ? byId(order.parse(tafsirKey).surah)?.nameSimple : ''} />
      <AudioSheet
        open={audioOpen} onClose={() => setAudioOpen(false)} index={index} order={order} draft={draft} onDraft={setDraft}
        canPlay={Boolean(reciters.reciter)} audio={settings.audio} onAudio={(p) => prefs.setAudio(p)} reciterName={reciters.reciter?.name}
        onPickReciter={() => { setAudioOpen(false); setReciterOpen(true) }}
        onPlay={(d) => { setPlayRange({ from: d.from, to: d.to }); player.playFrom(d.from) }}
      />
      <MemorySheet open={memOpen} onClose={() => setMemOpen(false)} draft={memDraft} onDraft={setMemDraft} surah={here ? byId(order.parse(here).surah) : null} onStart={startMemory} />
      <ReciterSheet open={reciterOpen} onClose={() => { setReciterOpen(false); setAudioOpen(true) }} reciters={reciters.list || []} current={reciters.reciter} onChoose={reciters.choose} />
      <VerseActions
        canPlay={Boolean(reciters.reciter)} open={Boolean(actionKey)} onClose={() => { setActionKey(null); setNote('') }} verseKey={actionKey} surahName={actionKey ? byId(order.parse(actionKey).surah)?.nameSimple : ''}
        saved={actionKey ? bookmarks.includes(actionKey) : false} note={note} canShare={typeof navigator !== 'undefined' && Boolean(navigator.share)}
        onPlayOnly={() => { setPlayRange({ from: actionKey, to: actionKey, stop: true }); player.playFrom(actionKey) }}
        onPlayFrom={() => { setPlayRange(null); player.playFrom(actionKey) }}
        onRepeat={() => openAudio(actionKey, actionKey)}
        onStart={() => openAudio(actionKey, draft && order.compare(draft.to, actionKey) >= 0 ? draft.to : null)}
        onEnd={() => openAudio(draft && order.compare(draft.from, actionKey) <= 0 ? draft.from : actionKey, actionKey)}
        onSave={() => prefs.toggleBookmark(actionKey)} onCopy={copy} onShare={share}
        extra={settings.show.tafsir && settings.tafsirId ? <li><button type="button" className="va-btn" data-testid="va-tafsir" onClick={() => { setTafsirKey(actionKey); setActionKey(null) }}>Read tafsir</button></li> : null}
      />
      {reciters.status === 'error' && <span className="sr-only" role="status">{friendlyError(reciters.error)}</span>}
    </>
  )
}
