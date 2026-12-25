import { useCallback, useEffect, useRef, useState } from 'react'
import { nextStep, delayFor, repeatValue } from '../lib/audioPlan.js'

// Plays verses one after another, following the learner's repeat / delay / speed / range choices (the rules are in lib/audioPlan.js).
// Audio only ever starts after the learner presses something. `audio` is the <audio> element the caller renders.
//
//   order      createOrder(...)       ensure(surah) -> Promise     urlFor(key) -> url|null
//   settings   prefs.audio            range {from,to}|null         onMove(key) the verse being played changed
//   onLeaveRange()                    the range is finished and playback carries on beyond it
export function useVersePlayer({ audioRef, order, ensure, urlFor, settings, range, onMove, onLeaveRange, onFail }) {
  const [state, setState] = useState({ key: null, playing: false, loading: false, failed: false, t: 0, d: 0, waiting: false })
  const live = useRef({})
  live.current = { settings, range, onMove, onLeaveRange, onFail, order, ensure, urlFor }
  const counts = useRef({ verse: 0, pass: 0 })
  const liveKey = useRef(null) // the verse being played, readable from event handlers without going stale
  const timer = useRef(null)
  const token = useRef(0) // a newer request makes an older, slower one do nothing

  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null } setState((s) => (s.waiting ? { ...s, waiting: false } : s)) }

  // keepPass: moving on inside a range keeps the count of passes made so far; a verse the learner picks starts the counts afresh.
  const load = useCallback(async (key, { keepPass = false } = {}) => {
    const a = audioRef.current
    const { order: o, ensure: en, urlFor: uf, settings: st } = live.current
    const mine = ++token.current
    clearTimer()
    counts.current = { verse: 0, pass: keepPass ? counts.current.pass : 0 }
    liveKey.current = key
    setState((s) => ({ ...s, key, loading: true, failed: false }))
    live.current.onMove?.(key)
    try {
      await en(o.parse(key).surah)
    } catch { if (mine === token.current) { setState((s) => ({ ...s, loading: false, failed: true, playing: false })); live.current.onFail?.() } return }
    if (mine !== token.current) return
    const url = uf(key)
    if (!url) { setState((s) => ({ ...s, loading: false, failed: true, playing: false })); return }
    a.src = url
    a.playbackRate = st.speed || 1
    a.defaultPlaybackRate = st.speed || 1
    try { await a.play() } catch { if (mine === token.current) setState((s) => ({ ...s, playing: false, loading: false })) }
  }, [audioRef])

  const onEnded = useCallback(() => {
    const a = audioRef.current
    const { settings: st, range: r, order: o } = live.current
    counts.current.verse += 1
    const cur = liveKey.current
    const step = nextStep({
      key: cur, nextKey: o.step(cur, 1), range: r, verseDone: counts.current.verse, passDone: counts.current.pass,
      repeatAyah: repeatValue(st.repeatAyah), repeatRange: repeatValue(st.repeatRange), stopAfterRange: st.stopAfterRange, autoAdvance: true,
    })
    const act = () => {
      timer.current = null
      setState((s) => (s.waiting ? { ...s, waiting: false } : s))
      if (step.type === 'replay') { a.currentTime = 0; a.play().catch(() => setState((s) => ({ ...s, playing: false }))); return }
      if (step.type === 'loop') { counts.current.pass += 1; load(step.key, { keepPass: true }); return }
      if (step.type === 'advance') { if (step.leaveRange) live.current.onLeaveRange?.(); load(step.key, { keepPass: !step.leaveRange }); return }
      setState((s) => ({ ...s, playing: false }))
    }
    const wait = step.type === 'stop' ? 0 : delayFor(st.delay, a.duration)
    if (wait > 0) { setState((s) => ({ ...s, waiting: true })); timer.current = setTimeout(act, wait) } else act()
  }, [audioRef, load])

  // wire the audio element's events
  useEffect(() => {
    const a = audioRef.current
    if (!a) return undefined
    const on = {
      play: () => setState((s) => ({ ...s, playing: true })),
      pause: () => { if (!a.ended) setState((s) => ({ ...s, playing: false })) },
      playing: () => setState((s) => ({ ...s, loading: false, failed: false })),
      waiting: () => setState((s) => ({ ...s, loading: true })),
      canplay: () => setState((s) => ({ ...s, loading: false })),
      error: () => { if (a.getAttribute('src')) { setState((s) => ({ ...s, failed: true, loading: false, playing: false })); live.current.onFail?.() } },
      timeupdate: () => setState((s) => ({ ...s, t: a.currentTime, d: a.duration })),
      loadedmetadata: () => setState((s) => ({ ...s, t: 0, d: a.duration })),
      ended: onEnded,
    }
    for (const [e, f] of Object.entries(on)) a.addEventListener(e, f)
    return () => { for (const [e, f] of Object.entries(on)) a.removeEventListener(e, f) }
  }, [audioRef, onEnded])

  // speed changes apply at once
  useEffect(() => { const a = audioRef.current; if (a) { a.playbackRate = settings.speed || 1; a.defaultPlaybackRate = settings.speed || 1 } }, [audioRef, settings.speed])
  useEffect(() => () => { clearTimer(); audioRef.current?.pause() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const playFrom = useCallback((key) => load(key), [load])
  const toggle = useCallback((fallbackKey) => {
    const a = audioRef.current
    if (state.waiting) { clearTimer(); setState((s) => ({ ...s, playing: false })); return }
    if (state.key && a.getAttribute('src') && !state.failed) { if (a.paused) a.play().catch(() => {}); else a.pause(); return }
    if (fallbackKey) load(fallbackKey)
  }, [audioRef, load, state.key, state.failed, state.waiting])
  const stop = useCallback(() => {
    token.current += 1; clearTimer()
    const a = audioRef.current
    liveKey.current = null
    a.pause(); a.removeAttribute('src'); a.load()
    setState({ key: null, playing: false, loading: false, failed: false, t: 0, d: 0, waiting: false })
  }, [audioRef])
  const step = useCallback((delta) => {
    const k = liveKey.current
    const n = k && live.current.order.step(k, delta)
    if (n) load(n)
  }, [load])
  const seek = useCallback((t) => { const a = audioRef.current; if (a) a.currentTime = t }, [audioRef])

  return { ...state, playFrom, toggle, stop, step, seek, counts }
}
