import { useState } from 'react'
import { api } from '../services/api.js'
import { prefs } from '../lib/prefs.js'
import { useAsync } from './useAsync.js'
import { usePrefs } from './usePrefs.js'

// The reciter list and the chosen reciter (the saved one if it still exists, otherwise the first). Same rules as the desktop reader:
// if the audio fails for a reciter of the first source and the second source has reciters (ids from 100001), switch to those.
export function useReciters() {
  const settings = usePrefs()
  const q = useAsync(() => api.reciters(), [])
  const list = q.data
  const [forced, setForced] = useState(null)
  const saved = list?.find((r) => r.id === settings.reciterId)
  const other = list?.find((r) => r.id >= 100001)
  const reciter = (forced && list?.find((r) => r.id === forced)) || saved || list?.[0]
  return {
    status: q.status, error: q.error, retry: q.retry, list, reciter,
    usingFallback: Boolean(list && settings.reciterId && !saved && !forced),
    choose: (id) => { setForced(null); prefs.set({ reciterId: id }) },
    failOver: () => { if (reciter && reciter.id < 100001 && other) setForced(other.id) },
  }
}
