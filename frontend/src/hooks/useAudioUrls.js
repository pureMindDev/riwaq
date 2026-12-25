import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api.js'

// Verse audio addresses for one reciter, loaded one Surah at a time and only when needed (a Juz can cross many Surahs).
export function useAudioUrls(reciterId) {
  const maps = useRef(new Map())      // surah -> Map(verseKey -> url)
  const inflight = useRef(new Map())  // surah -> Promise
  const [, bump] = useState(0)
  const [error, setError] = useState(null)
  useEffect(() => { maps.current = new Map(); inflight.current = new Map(); setError(null); bump((n) => n + 1) }, [reciterId])

  const ensure = useCallback((surah) => {
    if (reciterId == null) return Promise.resolve(null)
    if (maps.current.has(surah)) return Promise.resolve(maps.current.get(surah))
    if (!inflight.current.has(surah)) {
      const rid = reciterId
      const p = api.audio(surah, rid).then(
        (list) => {
          if (rid !== reciterId) return null
          const m = new Map(list.map((a) => [a.verseKey, a.url]))
          maps.current.set(surah, m); inflight.current.delete(surah); setError(null); bump((n) => n + 1)
          return m
        },
        (e) => { inflight.current.delete(surah); setError(e); throw e },
      )
      inflight.current.set(surah, p)
    }
    return inflight.current.get(surah)
  }, [reciterId])

  const urlFor = useCallback((key) => maps.current.get(Number(key.split(':')[0]))?.get(key) || null, [])
  return { ensure, urlFor, error, loaded: (surah) => maps.current.has(surah) }
}
