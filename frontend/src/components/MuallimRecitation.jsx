import { useEffect, useRef, useState } from 'react'
import MuallimFeedback from './MuallimFeedback.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { useLiveRecorder } from '../hooks/useLiveRecorder.js'
import { api, friendlyError } from '../services/api.js'

// Recite to the Muallim. `submit(blob)` sends the recording and must resolve to
// { id, passed, verdict, headline, corrections, ... }. Nothing is saved except the outcome.
const CONSENT_KEY = 'riwaq:muallim-consent'
const readConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } }

export default function MuallimRecitation({ submit, onResult, title = 'Recite to the Muallim', hint, passage }) {
  const status = useAsync(() => api.status(), [])
  const cancelled = useRef(false)
  const sendRef = useRef(null)
  // Pressing Stop sends the recording straight away (unless the learner cancelled it).
  const [blob, setBlob] = useState(null)
  const [live, setLive] = useState(null) // words marked so far while the learner is still reciting (only when `passage` is given)
  const rec = useLiveRecorder({ onRecorded: (b) => { setBlob(b); if (!cancelled.current) sendRef.current?.(b) } })
  const recording = rec.recording
  const [consent, setConsentState] = useState(readConsent)
  const setConsent = (v) => { setConsentState(v); try { localStorage.setItem(CONSENT_KEY, v ? '1' : '0') } catch { /* ignore */ } }
  const [state, setState] = useState({ status: 'idle' })
  const available = status.data?.recitation?.available === true
  // An engine is connected but nobody has yet checked it against qualified teachers' marking.
  const unvalidated = available && status.data?.recitation?.validated !== true

  async function send(audio = blob) {
    setState({ status: 'loading' })
    try {
      const data = await submit(audio)
      setState({ status: 'success', data })
      onResult?.(data)
    } catch (error) {
      setState({ status: 'error', error })
    }
  }
  sendRef.current = send
  function again() { setBlob(null); setLive(null); setState({ status: 'idle' }) }
  function start() { cancelled.current = false; setLive(null); rec.start() }
  function cancel() { cancelled.current = true; rec.stop(); setBlob(null); setLive(null); setState({ status: 'idle' }) }

  // While recording, the recording so far goes to the checker every few seconds (one request at a time) and the words reached are marked at once.
  const ps = passage?.surah, pf = passage?.from, pt = passage?.to
  useEffect(() => {
    if (!recording || !ps) return undefined
    let stopped = false, busy = false
    const startedAt = Date.now()
    const tick = async () => {
      if (stopped || busy || Date.now() - startedAt > 85000) return // past about a minute and a half the full check on Stop takes over
      const audio = rec.snapshot()
      if (!audio || audio.size < 6000) return
      busy = true
      try {
        const d = await api.live(audio, ps, pf, pt)
        const words = d.result?.mode === 'ai' ? d.result.words : null
        if (!stopped && words?.length) setLive(words)
      } catch { /* a missed tick is fine: the next one, or the full check on Stop, follows */ } finally { busy = false }
    }
    const t = setInterval(tick, 2500)
    return () => { stopped = true; clearInterval(t) }
  }, [recording, ps, pf, pt]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="card stack" aria-labelledby="mr-h">
      <h2 id="mr-h">{title}</h2>
      {hint && <p className="muted">{hint}</p>}
      {status.status === 'success' && !available && (
        <p className="status-note" role="alert">
          <strong>The Muallim is not available yet.</strong> No recognition service is connected to this site, so this step cannot be passed. The site owner needs to connect one.
        </p>
      )}
      {unvalidated && (
        <p className="status-note" role="note" data-testid="engine-unvalidated">
          <strong>Experimental.</strong> {status.data?.recitation?.mode === 'ai'
            ? 'The AI checker listens to every letter and vowel of your recitation and gives Tajweed notes, but it has not yet been checked against qualified teachers and it can be wrong. It decides your progress here, so if it marks you wrong when you are sure you were right, recite again and ask a teacher.'
            : 'The recognition service has not yet been checked against qualified teachers. It listens to words and letters only (it does not judge Tajweed), and it can be wrong. Treat its corrections as a practice aid, not a ruling, and check anything doubtful with a teacher.'}
        </p>
      )}
      {available && state.status !== 'success' && (
        <>
          {!consent && (
            <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I understand my recording is sent to the recognition service so the Muallim can listen. The audio is not stored.</label>
          )}
          <div className="actions">
            {!recording
              ? <button type="button" className="btn btn-secondary" disabled={!consent || state.status === 'loading'} onClick={start}>{state.status === 'error' ? 'Record again' : 'Start reciting'}</button>
              : <button type="button" className="btn btn-primary" onClick={rec.stop}>Stop and submit to the Muallim</button>}
            {recording && <button type="button" className="btn btn-link" onClick={cancel}>Cancel</button>}
            {state.status === 'error' && blob && <button type="button" className="btn btn-primary" onClick={() => send(blob)}>Submit to the Muallim</button>}
          </div>
          {consent && !recording && state.status === 'idle' && <p className="muted small-print">When you press Stop, your recording goes straight to the Muallim. <button type="button" className="btn btn-link" onClick={() => setConsent(false)}>Withdraw permission</button></p>}
          {recording && <p role="status">{passage ? 'Listening… each word is marked as you recite it. Press Stop when you finish.' : 'Listening… recite, then press Stop to submit.'}</p>}
          {recording && passage && <LiveWords words={live} />}
          {rec.error && <p className="form-error" role="alert">{rec.error}</p>}
          {state.status === 'loading' && <p role="status">The Muallim is listening…</p>}
          {state.status === 'error' && <p className="form-error" role="alert">{friendlyError(state.error)}</p>}
        </>
      )}
      {state.status === 'success' && (
        <>
          <MuallimFeedback feedback={state.data} words={state.data.result?.mode === 'ai' ? state.data.result.words : undefined} />
          {!state.data.passed && <div><button type="button" className="btn btn-primary" onClick={again}>Recite again</button></div>}
        </>
      )}
    </section>
  )
}

// The passage as it is being recited: reached words are green or red, the newest one stays neutral (its sound may still be cut off),
// and words not reached yet stay blurred so a memorised passage is never shown ahead of the learner.
function LiveWords({ words }) {
  if (!words) return <p className="muted small-print" data-testid="live-wait">Start reciting. Your words will appear here as you say them.</p>
  let last = -1
  words.forEach((w, i) => { if (w.status !== 'not_reached') last = i })
  return (
    <p className="muallim-words live-words" dir="rtl" lang="ar" data-testid="live-words">
      {words.map((w, i) => {
        const st = i === last && w.status === 'ok' ? 'pending' : w.status
        return <span key={i} className={`mw mw-${st}${st === 'not_reached' ? ' fl-blur' : ''}`}>{w.text} </span>
      })}
    </p>
  )
}
