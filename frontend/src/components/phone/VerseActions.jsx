import Sheet from '../Sheet.jsx'

// What you can do with one verse after tapping it.
export default function VerseActions({ open, onClose, verseKey, surahName, saved, onPlayOnly, onPlayFrom, onRepeat, onStart, onEnd, onSave, onCopy, onShare, canShare, note, extra, canPlay = true }) {
  if (!verseKey) return null
  const act = (fn, close = true) => () => { fn(); if (close) onClose() }
  return (
    <Sheet open={open} onClose={onClose} title={`${surahName} ${verseKey}`} testid="verse-actions">
      <ul className="va-list">
        <li><button type="button" className="va-btn" onClick={act(onPlayOnly)} disabled={!canPlay} data-testid="va-play-only">Play this verse</button></li>
        <li><button type="button" className="va-btn" onClick={act(onPlayFrom)} disabled={!canPlay} data-testid="va-play-from">Play from here</button></li>
        <li><button type="button" className="va-btn" onClick={act(onRepeat)}>Repeat this verse…</button></li>
        <li><button type="button" className="va-btn" onClick={act(onStart)} data-testid="va-start">Use as the start of a selection</button></li>
        <li><button type="button" className="va-btn" onClick={act(onEnd)} data-testid="va-end">Use as the end of a selection</button></li>
        <li><button type="button" className="va-btn" onClick={act(onSave, false)} data-testid="va-save">{saved ? '★ Remove from saved' : '☆ Save verse'}</button></li>
        <li><button type="button" className="va-btn" onClick={act(onCopy, false)} data-testid="va-copy">Copy verse</button></li>
        {canShare && <li><button type="button" className="va-btn" onClick={act(onShare)}>Share…</button></li>}
        {extra}
      </ul>
      {note && <p className="muted small-print" role="status" aria-live="polite" data-testid="va-note">{note}</p>}
    </Sheet>
  )
}
