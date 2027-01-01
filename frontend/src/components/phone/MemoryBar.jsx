// The strip shown while you recite from memory: record, stop and check, then the result.
export default function MemoryBar({ memory, label, consent, onConsent, canCheck, onRecord, onStop, onCancel, onAgain, onDone }) {
  const m = memory
  return (
    <div className="pr-mem" role="region" aria-label="Recite from memory" data-testid="memory-bar" data-phase={m.phase}>
      <p className="pr-mem-title"><strong>{label}</strong></p>
      {m.phase === 'ready' && (
        <>
          {!canCheck && <p role="status">The AI checker is not available on this site, so your recitation cannot be checked.</p>}
          {canCheck && !consent && <label className="check"><input type="checkbox" checked={consent} onChange={(e) => onConsent(e.target.checked)} /> My recording is sent to the recognition service while I recite, so it can mark each word. The audio is not stored.</label>}
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={!canCheck || !consent} onClick={onRecord} data-testid="memory-record">Start reciting</button>
            <button type="button" className="btn btn-link" onClick={onCancel}>Cancel</button>
          </div>
        </>
      )}
      {m.phase === 'recording' && (
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={onStop} data-testid="memory-stop">Stop</button>
          <button type="button" className="btn btn-link" onClick={onCancel}>Cancel</button>
          <span role="status">Listening… each word is marked as you recite it.</span>
        </div>
      )}
      {m.phase === 'checking' && <p role="status">Final check of your whole recitation…</p>}
      {m.phase === 'error' && (
        <>
          <p className="form-error" role="alert">{m.message}</p>
          <div className="actions"><button type="button" className="btn btn-primary" onClick={onAgain}>Try again</button><button type="button" className="btn btn-link" onClick={onDone}>Close</button></div>
        </>
      )}
      {m.phase === 'done' && (
        <>
          <p role="status" data-testid="memory-summary"><strong>{m.right} of {m.total} words right.</strong> {m.weak.length ? `${m.weak.length === 1 ? 'One verse was' : `${m.weak.length} verses were`} added to your Review list.` : 'Every verse was clean.'}</p>
          <p className="muted small-print mw-legend"><span className="mw-key mw-ok" /> Right <span className="mw-key mw-wrong" /> Try again <span className="mw-key mw-not_reached" /> Not reached. The AI can be wrong: if you are sure you were right, recite again.</p>
          <div className="actions"><button type="button" className="btn btn-primary" onClick={onAgain} data-testid="memory-again">Recite again</button><button type="button" className="btn btn-link" onClick={onDone}>Done</button></div>
        </>
      )}
    </div>
  )
}
