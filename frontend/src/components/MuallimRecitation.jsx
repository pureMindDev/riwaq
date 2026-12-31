import { useRef, useState } from 'react'
import MuallimFeedback from './MuallimFeedback.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { useRecorder } from '../hooks/useRecorder.js'
import { api, friendlyError } from '../services/api.js'

// Recite to the Muallim. `submit(blob)` sends the recording and must resolve to
// { id, passed, verdict, headline, corrections, ... }. Nothing is saved except the outcome.
const CONSENT_KEY = 'riwaq:muallim-consent'
const readConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } }

export default function MuallimRecitation({ submit, onResult, title = 'Recite to the Muallim', hint }) {
  const status = useAsync(() => api.status(), [])
  const cancelled = useRef(false)
  const sendRef = useRef(null)
  // Pressing Stop sends the recording straight away (unless the learner cancelled it).
  const rec = useRecorder({ onRecorded: (b) => { if (!cancelled.current) sendRef.current?.(b) } })
  const [consent, setConsentState] = useState(readConsent)
  const setConsent = (v) => { setConsentState(v); try { localStorage.setItem(CONSENT_KEY, v ? '1' : '0') } catch { /* ignore */ } }
  const [state, setState] = useState({ status: 'idle' })
  const available = status.data?.recitation?.available === true
  // An engine is connected but nobody has yet checked it against qualified teachers' marking.
  const unvalidated = available && status.data?.recitation?.validated !== true

  async function send(blob = rec.blob) {
    setState({ status: 'loading' })
    try {
      const data = await submit(blob)
      setState({ status: 'success', data })
      onResult?.(data)
    } catch (error) {
      setState({ status: 'error', error })
    }
  }
  sendRef.current = send
  function again() { rec.clear(); setState({ status: 'idle' }) }
  function start() { cancelled.current = false; rec.start() }
  function cancel() { cancelled.current = true; rec.stop(); rec.clear(); setState({ status: 'idle' }) }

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
            {rec.phase !== 'recording'
              ? <button type="button" className="btn btn-secondary" disabled={!consent || state.status === 'loading'} onClick={start}>{state.status === 'error' ? 'Record again' : 'Start reciting'}</button>
              : <button type="button" className="btn btn-primary" onClick={rec.stop}>Stop and submit to the Muallim</button>}
            {rec.phase === 'recording' && <button type="button" className="btn btn-link" onClick={cancel}>Cancel</button>}
            {state.status === 'error' && rec.blob && <button type="button" className="btn btn-primary" onClick={() => send(rec.blob)}>Submit to the Muallim</button>}
          </div>
          {consent && rec.phase === 'idle' && state.status === 'idle' && <p className="muted small-print">When you press Stop, your recording goes straight to the Muallim. <button type="button" className="btn btn-link" onClick={() => setConsent(false)}>Withdraw permission</button></p>}
          {rec.phase === 'recording' && <p role="status">Listening… recite, then press Stop to submit.</p>}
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
