import { useEffect, useRef, useState } from 'react'

// Plays ONE verse at a time. Never autoplays on page load: audio only starts
// after the learner presses a button (or continues a playback they started).
const fmt = (t) => (Number.isFinite(t) ? `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '00:00')
const Glyph = ({ d }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><path d={d} /></svg>
const PATHS = { prev: 'M6 5h2v14H6zM20 5v14L9 12z', next: 'M16 5h2v14h-2zM4 5l11 7L4 19z', play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', replay: 'M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z' }

export default function Player({ url, verseLabel, hasPrev, hasNext, onPrev, onNext, repeat, autoAdvance, onSettings, disabledReason, variant, children }) {
  const [time, setTime] = useState({ t: 0, d: 0 })
  const audioRef = useRef(null)
  const autoplayRef = useRef(false)
  const playsDone = useRef(0)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  // Load the new verse's audio whenever the URL changes.
  useEffect(() => {
    const a = audioRef.current
    const wasPlaying = Boolean(a.getAttribute('src')) && !a.paused && !a.ended // choosing another verse while listening keeps listening
    playsDone.current = 0
    setFailed(false)
    if (!url) {
      a.removeAttribute('src')
      a.load()
      setPlaying(false)
      setLoading(false)
      return
    }
    a.src = url
    a.load()
    setLoading(true)
    if (autoplayRef.current || wasPlaying) {
      autoplayRef.current = false
      a.play().catch(() => setPlaying(false))
    }
  }, [url])

  function toggle() {
    const a = audioRef.current
    if (failed) {
      setFailed(false)
      setLoading(true)
      a.load()
      return
    }
    if (a.paused) a.play().catch(() => setPlaying(false))
    else a.pause()
  }

  function replay() {
    const a = audioRef.current
    playsDone.current = 0
    a.currentTime = 0
    a.play().catch(() => setPlaying(false))
  }

  function go(fn) {
    autoplayRef.current = playing // keep playing only if it was already playing
    fn()
  }

  function ended() {
    const a = audioRef.current
    playsDone.current += 1
    if (repeat === 0 || playsDone.current < repeat) {
      a.currentTime = 0
      a.play().catch(() => setPlaying(false))
      return
    }
    playsDone.current = 0
    if (autoAdvance && hasNext) {
      autoplayRef.current = true
      onNext()
    } else {
      setPlaying(false)
    }
  }

  const disabled = !url
  let status = ''
  if (disabledReason) status = disabledReason
  else if (failed) status = 'This audio could not be loaded. Press “Try again”.'
  else if (loading) status = 'Loading audio…'
  else if (playing) status = `Playing ${verseLabel}`

  const audioEl = (
    <audio
        ref={audioRef}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onPlaying={() => setLoading(false)}
        onError={() => { if (audioRef.current?.getAttribute('src')) { setFailed(true); setLoading(false); setPlaying(false) } }}
        onEnded={ended}
        onTimeUpdate={(e) => setTime({ t: e.currentTarget.currentTime, d: e.currentTarget.duration })}
        onLoadedMetadata={(e) => setTime({ t: 0, d: e.currentTarget.duration })}
      />
  )
  if (variant === 'panel') {
    return (
      <div className="player player-panel" role="group" aria-label="Audio player">
        {audioEl}
        <p className="player-status" role="status" aria-live="polite">{status || verseLabel}</p>
        <div className="pp-main">
          <button type="button" className="pp-btn" aria-label="Previous verse" onClick={() => go(onPrev)} disabled={!hasPrev}><Glyph d={PATHS.prev} /></button>
          <button type="button" className="pp-play" aria-label={failed ? 'Try again' : playing ? 'Pause' : 'Play'} onClick={toggle} disabled={disabled}><Glyph d={playing && !failed ? PATHS.pause : PATHS.play} /></button>
          <button type="button" className="pp-btn" aria-label="Next verse" onClick={() => go(onNext)} disabled={!hasNext}><Glyph d={PATHS.next} /></button>
          <button type="button" className="pp-btn" aria-label="Replay" title="Replay this verse" onClick={replay} disabled={disabled}><Glyph d={PATHS.replay} /></button>
        </div>
        <div className="pp-seek">
          <input type="range" aria-label="Position in this verse" min="0" max={Number.isFinite(time.d) && time.d > 0 ? time.d : 0} step="0.1" value={Math.min(time.t || 0, time.d || 0)} disabled={disabled || !(time.d > 0)}
            onChange={(e) => { audioRef.current.currentTime = Number(e.target.value) }} />
          <span className="pp-time">{fmt(time.t)} / {fmt(time.d)}</span>
        </div>
        <div className="pp-extra">
          {children}
        </div>
        <details className="player-more">
          <summary>Repeat &amp; options{repeat !== 1 ? ` (repeat ${repeat === 0 ? 'until stopped' : `${repeat}×`})` : ''}</summary>
          <div className="player-options">
            <label>Repeat each verse{' '}<select value={repeat} onChange={(e) => onSettings({ repeat: Number(e.target.value) })}><option value={1}>Play once</option><option value={3}>3 times</option><option value={5}>5 times</option><option value={10}>10 times</option><option value={0}>Until I stop</option></select></label>
            <label className="check"><input type="checkbox" checked={autoAdvance} onChange={(e) => onSettings({ autoAdvance: e.target.checked })} />Continue to the next verse</label>
          </div>
        </details>
      </div>
    )
  }

  return (
    <div className="player" role="group" aria-label="Audio player">
      {audioEl}
      <p className="player-status" role="status" aria-live="polite">{status || verseLabel}</p>
      <div className="player-buttons">
        <button type="button" className="btn btn-secondary" aria-label="Previous verse" onClick={() => go(onPrev)} disabled={!hasPrev}>Prev</button>
        <button type="button" className="btn btn-primary" onClick={toggle} disabled={disabled}>
          {failed ? 'Try again' : playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={replay} disabled={disabled}>Replay</button>
        <button type="button" className="btn btn-secondary" aria-label="Next verse" onClick={() => go(onNext)} disabled={!hasNext}>Next</button>
      </div>
      <details className="player-more">
        <summary>Repeat &amp; options{repeat !== 1 ? ` (repeat ${repeat === 0 ? 'until stopped' : `${repeat}×`})` : ''}</summary>
        <div className="player-options">
          <label>
            Repeat each verse{' '}
            <select value={repeat} onChange={(e) => onSettings({ repeat: Number(e.target.value) })}>
              <option value={1}>Play once</option>
              <option value={3}>3 times</option>
              <option value={5}>5 times</option>
              <option value={10}>10 times</option>
              <option value={0}>Until I stop</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={autoAdvance} onChange={(e) => onSettings({ autoAdvance: e.target.checked })} />
            Continue to the next verse
          </label>
        </div>
      </details>
    </div>
  )
}
