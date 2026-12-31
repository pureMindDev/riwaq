import { useEffect, useState } from 'react'
import { api, friendlyError } from '../services/api.js'

// The lists of translations and tafsirs the provider offers. Loaded the first time `wanted` is true, then kept for the session.
let cached = null
export function useReaderResources(wanted) {
  const [state, setState] = useState(cached ? { status: 'success', ...cached } : { status: 'idle' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!wanted || state.status === 'success' || state.status === 'loading') return undefined
    let live = true
    setState({ status: 'loading' })
    api.readerResources().then(
      (d) => { cached = { translations: d.translations, tafsirs: d.tafsirs }; if (live) setState({ status: 'success', ...cached }) },
      (e) => { if (live) setState({ status: 'error', error: friendlyError(e) }) },
    )
    return () => { live = false }
  }, [wanted, attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, retry: () => { setState({ status: 'idle' }); setAttempt((a) => a + 1) } }
}
