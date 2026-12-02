import { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api.js'
import { useAsync } from './useAsync.js'
import { usePrefs } from './usePrefs.js'

// The reciter choice and the verse audio for one or more Surahs (a Mushaf page can hold more than one).
// Same rules as the verse viewer: the saved reciter if it exists, otherwise the first; if the audio fails and the
// second source has reciters (ids from 100001), switch to it.
export function useReciterAudio(surahs) {
  const settings = usePrefs()
  const reciters = useAsync(() => api.reciters(), [])
  const list = reciters.data
  const saved = list?.find((r) => r.id === settings.reciterId)
  const otherSource = list?.find((r) => r.id >= 100001)
  const [switched, setSwitched] = useState(false)
  const key = surahs.join(',')
  useEffect(() => { setSwitched(false) }, [key])
  const reciter = (switched && otherSource) || saved || list?.[0]
  const audio = useAsync(
    () => Promise.all(surahs.map((s) => api.audio(s, reciter.id))).then((a) => a.flat()),
    [key, reciter?.id],
    { enabled: Boolean(reciter) && surahs.length > 0 },
  )
  useEffect(() => { if (audio.status === 'error' && reciter && reciter.id < 100001 && otherSource) setSwitched(true) }, [audio.status, reciter, otherSource])
  const urlByKey = useMemo(() => new Map((audio.data || []).map((a) => [a.verseKey, a.url])), [audio.data])
  const usingFallback = Boolean(list && settings.reciterId && !saved && reciter && !switched)
  return { settings, reciters, list, reciter, usingFallback, audio, urlByKey, setSwitched }
}
