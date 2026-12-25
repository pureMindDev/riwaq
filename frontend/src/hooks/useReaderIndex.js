import { useAsync } from './useAsync.js'
import { api } from '../services/api.js'

// The reader's index (Surahs, Juz, Hizb, Ruku') is the same for everyone and never changes while the app is open: ask once.
let cached = null
export const useReaderIndex = () => useAsync(() => (cached ? Promise.resolve(cached) : api.readerIndex().then((d) => { cached = d; return d })), [])
