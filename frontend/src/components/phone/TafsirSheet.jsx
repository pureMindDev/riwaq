import { useEffect, useState } from 'react'
import Sheet from '../Sheet.jsx'
import { api, friendlyError } from '../../services/api.js'

// The tafsir (commentary) for one verse, read from the provider when asked for. Shown as plain paragraphs.
export default function TafsirSheet({ open, onClose, verseKey, tafsirId, tafsirName, surahName }) {
  const [state, setState] = useState({ status: 'idle' })
  useEffect(() => {
    if (!open || !verseKey || !tafsirId) return undefined
    let live = true
    setState({ status: 'loading' })
    api.readerTafsir(verseKey, tafsirId).then((d) => live && setState({ status: 'success', data: d }), (e) => live && setState({ status: 'error', message: friendlyError(e) }))
    return () => { live = false }
  }, [open, verseKey, tafsirId])
  if (!verseKey) return null
  return (
    <Sheet open={open} onClose={onClose} title={`Tafsir · ${surahName} ${verseKey}`} tall testid="tafsir-sheet">
      {state.status === 'loading' && <p role="status">Loading the tafsir…</p>}
      {state.status === 'error' && <p className="form-error" role="alert">{state.message}</p>}
      {state.status === 'success' && (state.data.paragraphs.length
        ? <div className="tf-body" dir="auto">{state.data.paragraphs.map((p, i) => <p key={i}>{p}</p>)}<p className="muted small-print">{state.data.name || tafsirName}</p></div>
        : <p>This tafsir has no text for this verse.</p>)}
    </Sheet>
  )
}
