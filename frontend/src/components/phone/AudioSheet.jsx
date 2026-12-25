import { useState } from 'react'
import Sheet from '../Sheet.jsx'
import { DELAY_CHOICES, REPEAT_CHOICES, SPEED_CHOICES, delayLabel, repeatLabel, repeatStored } from '../../lib/audioPlan.js'

// "Play audio": the verses to play (start and end), who recites, and how: repeats, pauses, speed, and what happens after the range.
function VersePick({ legend, index, value, onChange }) {
  const [s, v] = value.split(':').map(Number)
  const max = index.surahs[s - 1].versesCount
  return (
    <fieldset className="as-pick">
      <legend>{legend}</legend>
      <label><span className="sr-only">{legend}: Surah</span>
        <select aria-label={`${legend}: Surah`} value={s} onChange={(e) => onChange(`${e.target.value}:1`)}>
          {index.surahs.map((x) => <option key={x.id} value={x.id}>{x.id}. {x.nameSimple}</option>)}
        </select>
      </label>
      <label><span className="sr-only">{legend}: Verse</span>
        <select aria-label={`${legend}: Verse`} value={v} onChange={(e) => onChange(`${s}:${e.target.value}`)}>
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Verse {n}</option>)}
        </select>
      </label>
    </fieldset>
  )
}

export default function AudioSheet({ open, onClose, index, order, draft, onDraft, audio, onAudio, reciterName, onPickReciter, onPlay, mixed, canPlay = true }) {
  const [more, setMore] = useState(false)
  const bad = !draft || order.compare(draft.from, draft.to) > 0 || !canPlay
  const repeatSelect = (id, label, field) => (
    <div className="field"><label htmlFor={id}>{label}</label>
      <select id={id} value={String(repeatStored(audio[field] === 'inf' ? Infinity : audio[field]))} onChange={(e) => onAudio({ [field]: e.target.value === 'inf' ? 'inf' : Number(e.target.value) })}>
        {REPEAT_CHOICES.map((n) => <option key={String(n)} value={String(repeatStored(n))}>{repeatLabel(n)}</option>)}
      </select>
    </div>
  )
  return (
    <Sheet open={open} onClose={onClose} title="Play audio" testid="audio-sheet" className="sh-tall"
      footer={(
        <div className="as-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={bad} onClick={() => { onPlay(draft); onClose() }} data-testid="audio-play">Play</button>
        </div>
      )}>
      {draft && <VersePick legend="Start" index={index} value={draft.from} onChange={(k) => onDraft({ from: k, to: order.compare(k, draft.to) > 0 ? k : draft.to })} />}
      {draft && <VersePick legend="End" index={index} value={draft.to} onChange={(k) => onDraft({ ...draft, to: k })} />}
      {draft && order.compare(draft.from, draft.to) > 0 && <p className="error-text" role="alert">The end must come after the start.</p>}
      {!canPlay && <p className="muted small-print" role="status">The list of reciters is still loading.</p>}
      <button type="button" className="as-reciter" onClick={onPickReciter}><span>Reciter</span><strong>{reciterName || 'Choose'}</strong><span aria-hidden="true">&rsaquo;</span></button>
      {mixed && <p className="muted small-print">This reciter’s audio is read verse by verse.</p>}
      {repeatSelect('as-rr', 'Repeat the selection', 'repeatRange')}
      {repeatSelect('as-ra', 'Repeat each verse', 'repeatAyah')}
      <button type="button" className="link-btn as-more" aria-expanded={more} onClick={() => setMore((m) => !m)}>{more ? 'Hide' : 'Show'} advanced settings</button>
      {more && (
        <div className="as-adv" data-testid="audio-advanced">
          <div className="field"><label htmlFor="as-delay">Pause between verses</label>
            <select id="as-delay" value={String(audio.delay)} onChange={(e) => onAudio({ delay: e.target.value === 'verse' ? 'verse' : Number(e.target.value) })}>
              {DELAY_CHOICES.map((d) => <option key={String(d)} value={String(d)}>{delayLabel(d)}</option>)}
            </select>
            <p className="field-hint">“As long as the verse” leaves a silence for you to repeat after the reciter.</p>
          </div>
          <fieldset className="as-speed"><legend>Playback speed</legend>
            {SPEED_CHOICES.map((s) => (
              <label key={s.key} className={`as-seg${audio.speed === s.rate ? ' on' : ''}`}>
                <input type="radio" name="as-speed" checked={audio.speed === s.rate} onChange={() => onAudio({ speed: s.rate })} />{s.label}
              </label>
            ))}
          </fieldset>
          <label className="check"><input type="checkbox" checked={audio.stopAfterRange} onChange={(e) => onAudio({ stopAfterRange: e.target.checked })} />Stop when the selection ends</label>
          <p className="field-hint">If this is off, the audio carries on with the verses after the selection.</p>
          <label className="check"><input type="checkbox" checked={audio.scroll} onChange={(e) => onAudio({ scroll: e.target.checked })} />Scroll to the verse being played</label>
        </div>
      )}
    </Sheet>
  )
}
