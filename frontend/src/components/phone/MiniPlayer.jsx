// The small player bar that appears once audio has been started: previous, play or pause, next, and a way to stop.
const Glyph = ({ d }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><path d={d} /></svg>
const P = { prev: 'M6 5h2v14H6zM20 5v14L9 12z', next: 'M16 5h2v14h-2zM4 5l11 7L4 19z', play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z' }

export default function MiniPlayer({ label, reciter, status, playing, range, onToggle, onPrev, onNext, onStop, onOpen, time, onSeek, hasPrev, hasNext }) {
  return (
    <div className="pr-mini" role="group" aria-label="Audio player" data-testid="mini-player">
      <div className="pr-mini-row">
        <button type="button" className="pr-mini-info" onClick={onOpen} aria-label="Audio options">
          <strong>{label}</strong>
          <small role="status" aria-live="polite">{status || [reciter, range ? `Range ${range.from} → ${range.to}` : null].filter(Boolean).join(' · ')}</small>
        </button>
        <button type="button" className="pr-ic" aria-label="Previous verse" onClick={onPrev} disabled={!hasPrev}><Glyph d={P.prev} /></button>
        <button type="button" className="pr-ic pr-play" aria-label={playing ? 'Pause' : 'Play'} onClick={onToggle}><Glyph d={playing ? P.pause : P.play} /></button>
        <button type="button" className="pr-ic" aria-label="Next verse" onClick={onNext} disabled={!hasNext}><Glyph d={P.next} /></button>
        <button type="button" className="pr-ic" aria-label="Stop and close player" onClick={onStop}>&times;</button>
      </div>
      <input className="pr-seek" type="range" aria-label="Position in this verse" min="0" max={time.d > 0 ? time.d : 0} step="0.1" value={Math.min(time.t || 0, time.d || 0)} disabled={!(time.d > 0)} onChange={(e) => onSeek(Number(e.target.value))} />
    </div>
  )
}
