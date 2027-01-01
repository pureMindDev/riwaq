import { useCallback, useEffect, useRef, useState } from 'react'

// Microphone recording that can be read while it is still going: snapshot() returns everything recorded so far as one playable Blob
// (the recorder hands over a chunk every second, and the chunks joined in order are a valid, shorter recording).
export function useLiveRecorder({ onRecorded } = {}) {
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState(null)
  const streamRef = useRef(null)
  const recRef = useRef(null)
  const chunks = useRef([])
  const mime = useRef('audio/webm')
  const doneRef = useRef(onRecorded)
  useEffect(() => { doneRef.current = onRecorded })

  const release = useCallback(() => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null }, [])
  useEffect(() => () => { try { recRef.current?.state === 'recording' && recRef.current.stop() } catch { /* ignore */ } release() }, [release])

  const start = useCallback(async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setError('This browser cannot record audio. Try a recent Chrome, Edge, Firefox or Safari.'); return false }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunks.current = []
      const rec = new MediaRecorder(stream)
      mime.current = rec.mimeType || 'audio/webm'
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      rec.onstop = () => { release(); setRecording(false); doneRef.current?.(new Blob(chunks.current, { type: mime.current })) }
      recRef.current = rec
      rec.start(1000)
      setRecording(true)
      return true
    } catch (err) {
      release()
      setError(err?.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in your browser settings to record.' : 'Could not start the microphone.')
      return false
    }
  }, [release])

  const stop = useCallback(() => { try { recRef.current?.state === 'recording' && recRef.current.stop() } catch { /* ignore */ } }, [])
  const snapshot = useCallback(() => (chunks.current.length ? new Blob(chunks.current, { type: mime.current }) : null), [])
  return { recording, error, start, stop, snapshot }
}
