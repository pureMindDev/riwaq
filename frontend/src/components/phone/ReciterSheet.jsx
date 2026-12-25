import { useEffect, useRef, useState } from 'react'
import Sheet from '../Sheet.jsx'
import { api } from '../../services/api.js'

// Choose who recites. "Hear a sample" plays the first verse of Al-Fatihah by that reciter.
export default function ReciterSheet({ open, onClose, reciters, current, onChoose }) {
  const [q, setQ] = useState('')
  const [sampling, setSampling] = useState(null) // reciter id being heard
  const [msg, setMsg] = useState('')
  const audio = useRef(null)
  const stopSample = () => { audio.current?.pause(); audio.current = null; setSampling(null) }
  useEffect(() => { if (!open) { stopSample(); setMsg('') } }, [open])
  useEffect(() => () => audio.current?.pause(), [])

  async function sample(r) {
    if (sampling === r.id) { stopSample(); return }
    stopSample(); setMsg('')
    try {
      const list = await api.audio(1, r.id)
      const url = list.find((a) => a.verseKey === '1:1')?.url
      if (!url) { setMsg('No sample is available for this reciter.'); return }
      const a = new Audio(url)
      audio.current = a
      a.addEventListener('ended', () => setSampling(null))
      a.addEventListener('error', () => { setSampling(null); setMsg('The sample could not be played.') })
      setSampling(r.id)
      await a.play()
    } catch { setSampling(null); setMsg('The sample could not be played.') }
  }
  const term = q.trim().toLowerCase()
  const shown = (reciters || []).filter((r) => !term || r.name.toLowerCase().includes(term))
  return (
    <Sheet open={open} onClose={onClose} title="Choose a reciter" testid="reciter-sheet" className="sh-tall">
      <div className="field"><label htmlFor="rc-q">Search reciters</label><input id="rc-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {msg && <p className="error-text" role="alert">{msg}</p>}
      <ul className="rc-list" role="radiogroup" aria-label="Reciters">
        {shown.map((r) => (
          <li key={r.id} className="rc-item">
            <button type="button" role="radio" aria-checked={r.id === current?.id} className="rc-pick" onClick={() => { stopSample(); onChoose(r.id); onClose() }}>
              <span className="rc-dot" aria-hidden="true" /><span className="rc-name"><strong>{r.name}</strong>{r.style ? <small>{r.style}</small> : null}</span>
            </button>
            <button type="button" className="rc-play" aria-label={sampling === r.id ? `Stop the sample of ${r.name}` : `Hear a sample of ${r.name}`} onClick={() => sample(r)}>{sampling === r.id ? '■' : '▶'}</button>
          </li>
        ))}
        {shown.length === 0 && <li className="muted">No reciter matches.</li>}
      </ul>
    </Sheet>
  )
}
