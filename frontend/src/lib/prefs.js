// Small preferences kept on THIS device only (never sent to the server):
// the player's repeat settings, the chosen reciter, and the last verse listened to.
// Learning progress lives on the server, in the learner's account.
export const PREFS_KEY = 'digital-tahfidh:prefs:v1'
export const READER_VIEWS = ['mushaf', 'list']
export const READER_WIDTHS = ['compact', 'comfortable', 'large']
export const READER_THEMES = ['emerald', 'sand', 'white', 'night']
export const PHONE_VIEWS = ['flow', 'mushaf', 'list']
export const SCOPES = ['surah', 'page', 'juz', 'hizb', 'ruku']
export const ARABIC_SIZE = { min: 20, max: 48, def: 28 }
export const TRANS_SIZE = { min: 13, max: 26, def: 16 }
const REPEATS = [0, 1, 3, 5, 11, 19, 'inf'] // 'inf' is stored as text because JSON cannot hold Infinity
const DELAYS = [0, 1000, 2000, 3000, 5000, 'verse']
const SPEEDS = [0.75, 1, 1.25]
const MAX_WEAK = 300
const MAX_BOOKMARKS = 200
const MAX_RECENT = 6
const defaultAudio = () => ({ repeatAyah: 0, repeatRange: 0, delay: 0, speed: 1, stopAfterRange: true, scroll: true })
const defaults = () => ({
  reciterId: null, repeat: 1, autoAdvance: true, lastPosition: null, readerView: 'mushaf', readerWidth: 'comfortable', readerDock: null, readerTheme: 'emerald',
  // the phone reader
  phoneView: 'flow', scope: 'surah', arabicSize: ARABIC_SIZE.def, transSize: TRANS_SIZE.def, autoScrollSpeed: 2,
  show: { arabic: true, translation: false, tafsir: false, wbw: false, tajweed: false },
  translationId: null, tafsirId: null, wbwLang: 'en', audio: defaultAudio(), bookmarks: [], recent: [], weak: [],
})

const intIn = (v, min, max, def) => (Number.isInteger(v) && v >= min && v <= max ? v : def)
const keyOk = (k) => typeof k === 'string' && /^\d{1,3}:\d{1,3}$/.test(k)
// Everything read back from storage is checked: a damaged or old value falls back to its default, it never reaches the UI.
function cleanPhone(data) {
  const d = defaults()
  const a = data.audio && typeof data.audio === 'object' ? data.audio : {}
  const sh = data.show && typeof data.show === 'object' ? data.show : {}
  return {
    phoneView: PHONE_VIEWS.includes(data.phoneView) ? data.phoneView : d.phoneView,
    scope: SCOPES.includes(data.scope) ? data.scope : d.scope,
    arabicSize: intIn(data.arabicSize, ARABIC_SIZE.min, ARABIC_SIZE.max, d.arabicSize),
    transSize: intIn(data.transSize, TRANS_SIZE.min, TRANS_SIZE.max, d.transSize),
    autoScrollSpeed: intIn(data.autoScrollSpeed, 1, 5, d.autoScrollSpeed),
    show: {
      arabic: sh.arabic !== false,
      translation: sh.translation === true, tafsir: sh.tafsir === true, wbw: sh.wbw === true, tajweed: sh.tajweed === true,
    },
    translationId: Number.isInteger(data.translationId) && data.translationId > 0 ? data.translationId : null,
    tafsirId: Number.isInteger(data.tafsirId) && data.tafsirId > 0 ? data.tafsirId : null,
    wbwLang: typeof data.wbwLang === 'string' && /^[a-z]{2,3}$/.test(data.wbwLang) ? data.wbwLang : 'en',
    audio: {
      repeatAyah: REPEATS.includes(a.repeatAyah) ? a.repeatAyah : 0,
      repeatRange: REPEATS.includes(a.repeatRange) ? a.repeatRange : 0,
      delay: DELAYS.includes(a.delay) ? a.delay : 0,
      speed: SPEEDS.includes(a.speed) ? a.speed : 1,
      stopAfterRange: a.stopAfterRange !== false,
      scroll: a.scroll !== false,
    },
    weak: Array.isArray(data.weak)
      ? data.weak.filter((b) => b && keyOk(b.key) && Number.isFinite(b.at)).slice(0, MAX_WEAK).map((b) => ({ key: b.key, at: b.at }))
      : [],
    bookmarks: Array.isArray(data.bookmarks)
      ? data.bookmarks.filter((b) => b && keyOk(b.key) && Number.isFinite(b.at)).slice(0, MAX_BOOKMARKS).map((b) => ({ key: b.key, at: b.at }))
      : [],
    recent: Array.isArray(data.recent)
      ? data.recent.filter((r) => r && Number.isInteger(r.surah) && Number.isInteger(r.verse) && Number.isInteger(r.page) && r.page >= 1 && r.page <= 604).slice(0, MAX_RECENT)
          .map((r) => ({ surah: r.surah, verse: r.verse, page: r.page, surahName: typeof r.surahName === 'string' ? r.surahName.slice(0, 60) : undefined, at: Number.isFinite(r.at) ? r.at : 0 }))
      : [],
  }
}

export function createPrefs(storage) {
  const listeners = new Set()
  let state = defaults()
  try {
    const raw = storage?.getItem(PREFS_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      state = {
        reciterId: Number.isInteger(data.reciterId) ? data.reciterId : null,
        repeat: [0, 1, 3, 5, 10].includes(data.repeat) ? data.repeat : 1,
        autoAdvance: data.autoAdvance !== false,
        lastPosition: data.lastPosition && Number.isInteger(data.lastPosition.surah) && Number.isInteger(data.lastPosition.verse)
          ? { ...data.lastPosition, page: Number.isInteger(data.lastPosition.page) && data.lastPosition.page >= 1 && data.lastPosition.page <= 604 ? data.lastPosition.page : undefined }
          : null,
        readerView: READER_VIEWS.includes(data.readerView) ? data.readerView : 'mushaf',
        readerWidth: READER_WIDTHS.includes(data.readerWidth) ? data.readerWidth : 'comfortable',
        readerTheme: READER_THEMES.includes(data.readerTheme) ? data.readerTheme : 'emerald',
        readerDock: data.readerDock === 'mini' || data.readerDock === 'open' ? data.readerDock : null,
        ...cleanPhone(data),
      }
    }
  } catch { state = defaults() } // unreadable preferences are not worth keeping

  const commit = (next) => {
    state = next
    try { storage?.setItem(PREFS_KEY, JSON.stringify(state)) } catch { /* preferences are optional */ }
    listeners.forEach((l) => l())
  }
  return {
    get: () => state,
    subscribe(l) { listeners.add(l); return () => listeners.delete(l) },
    set: (patch) => commit({ ...state, ...patch }),
    setLastPosition(pos) {
      const c = state.lastPosition
      if (!c || c.surah !== pos.surah || c.verse !== pos.verse || c.page !== pos.page) commit({ ...state, lastPosition: pos })
    },
    // Phone reader: a short list of recent places (newest first, one per Surah) and device-only bookmarks.
    addRecent(pos) {
      const entry = { surah: pos.surah, verse: pos.verse, page: pos.page, surahName: pos.surahName, at: Date.now() }
      commit({ ...state, recent: [entry, ...state.recent.filter((r) => r.surah !== pos.surah)].slice(0, MAX_RECENT) })
    },
    toggleBookmark(key) {
      if (!keyOk(key)) return false
      const has = state.bookmarks.some((b) => b.key === key)
      commit({ ...state, bookmarks: has ? state.bookmarks.filter((b) => b.key !== key) : [{ key, at: Date.now() }, ...state.bookmarks].slice(0, MAX_BOOKMARKS) })
      return !has
    },
    // Recite-from-memory results: verses with a wrong or skipped word are kept for review; verses recited cleanly leave the list.
    recordMemory({ weak = [], clean = [] }) {
      const drop = new Set([...weak, ...clean].filter(keyOk))
      const add = weak.filter(keyOk).map((key) => ({ key, at: Date.now() }))
      commit({ ...state, weak: [...add, ...state.weak.filter((w) => !drop.has(w.key))].slice(0, MAX_WEAK) })
    },
    clearWeak: (key) => commit({ ...state, weak: state.weak.filter((w) => w.key !== key) }),
    setAudio: (patch) => commit({ ...state, audio: { ...state.audio, ...patch } }),
    setShow: (patch) => commit({ ...state, show: { ...state.show, ...patch } }),
    clear: () => commit(defaults()),
  }
}

const safe = (() => {
  try { const s = globalThis.localStorage; s.setItem('__p', '1'); s.removeItem('__p'); return s } catch { return null }
})()
export const prefs = createPrefs(safe)
