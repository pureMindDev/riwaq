import test from 'node:test'
import assert from 'node:assert/strict'
import { createPrefs, PREFS_KEY } from './prefs.js'

const OLD = ['reciterId', 'repeat', 'autoAdvance', 'lastPosition', 'readerView', 'readerWidth', 'readerDock', 'readerTheme']
const oldKeys = (st) => Object.fromEntries(OLD.map((k) => [k, st[k]]))
const fake = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }

test('defaults, and settings survive a reload', () => {
  const st = fake()
  const a = createPrefs(st)
  assert.deepEqual(oldKeys(a.get()), { reciterId: null, repeat: 1, autoAdvance: true, lastPosition: null, readerView: 'mushaf', readerWidth: 'comfortable', readerDock: null, readerTheme: 'emerald' })
  a.set({ repeat: 3, reciterId: 7 })
  a.setLastPosition({ surah: 2, surahName: 'x', verse: 5 })
  const b = createPrefs(st)
  assert.deepEqual([b.get().repeat, b.get().reciterId, b.get().lastPosition.verse], [3, 7, 5])
})

test('unreadable or tampered preferences fall back to defaults', () => {
  const st = fake()
  st.setItem(PREFS_KEY, '{nope')
  assert.equal(createPrefs(st).get().repeat, 1)
  st.setItem(PREFS_KEY, JSON.stringify({ repeat: 999, reciterId: 'x', lastPosition: { surah: 'a' } }))
  assert.deepEqual(oldKeys(createPrefs(st).get()), { reciterId: null, repeat: 1, autoAdvance: true, lastPosition: null, readerView: 'mushaf', readerWidth: 'comfortable', readerDock: null, readerTheme: 'emerald' })
})

test('works without any storage', () => {
  const p = createPrefs(null)
  p.set({ repeat: 5 })
  assert.equal(p.get().repeat, 5)
})

test('the reader\u2019s page, view and width are remembered, and bad values are ignored', () => {
  const st = new Map(); const store = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, v) }
  const a = createPrefs(store)
  a.setLastPosition({ surah: 2, surahName: 'Al-Baqarah', verse: 255, page: 42 })
  a.set({ readerView: 'list', readerWidth: 'large', readerTheme: 'night' })
  const b = createPrefs(store).get()
  assert.deepEqual([b.lastPosition.page, b.lastPosition.verse, b.readerView, b.readerWidth, b.readerTheme], [42, 255, 'list', 'large', 'night'])
  st.set(PREFS_KEY, JSON.stringify({ readerView: 'cinema', readerWidth: 'huge', readerTheme: 'neon', lastPosition: { surah: 2, verse: 1, page: 9999 } }))
  const c = createPrefs(store).get()
  assert.deepEqual([c.readerView, c.readerWidth, c.readerTheme, c.lastPosition.page], ['mushaf', 'comfortable', 'emerald', undefined])
})

test('phone reader settings: defaults, and they survive a reload', () => {
  const st = fake()
  const a = createPrefs(st)
  const d = a.get()
  assert.deepEqual([d.phoneView, d.scope, d.arabicSize, d.autoScrollSpeed, d.show.arabic, d.show.translation, d.bookmarks, d.recent], ['flow', 'surah', 28, 2, true, false, [], []])
  assert.deepEqual(d.audio, { repeatAyah: 0, repeatRange: 0, delay: 0, speed: 1, stopAfterRange: true, scroll: true })
  a.set({ scope: 'juz', arabicSize: 36, phoneView: 'list' })
  a.setAudio({ speed: 1.25, repeatAyah: 3, delay: 'verse' })
  a.setShow({ translation: true })
  const b = createPrefs(st).get()
  assert.deepEqual([b.scope, b.arabicSize, b.phoneView, b.audio.speed, b.audio.repeatAyah, b.audio.delay, b.show.translation, b.show.arabic], ['juz', 36, 'list', 1.25, 3, 'verse', true, true])
})

test('phone reader settings: a bad value never gets through', () => {
  const st = fake()
  st.setItem(PREFS_KEY, JSON.stringify({ phoneView: 'x', scope: 'week', arabicSize: 5000, transSize: 'big', autoScrollSpeed: 9, show: { arabic: 'no', translation: 1 }, translationId: -4, wbwLang: '<script>',
    audio: { repeatAyah: 7, repeatRange: 'inf', delay: 99, speed: 3, stopAfterRange: 'yes', scroll: 0 }, bookmarks: [{ key: 'bad', at: 1 }, { key: '2:255', at: 5 }, null], recent: [{ surah: 2, verse: 1, page: 9999 }, { surah: 3, verse: 1, page: 50, at: 'x' }] }))
  const g = createPrefs(st).get()
  assert.deepEqual([g.phoneView, g.scope, g.arabicSize, g.transSize, g.autoScrollSpeed], ['flow', 'surah', 28, 16, 2])
  assert.deepEqual(g.show, { arabic: true, translation: false, tafsir: false, wbw: false, tajweed: false })
  assert.deepEqual([g.translationId, g.wbwLang], [null, 'en'])
  assert.deepEqual(g.audio, { repeatAyah: 0, repeatRange: 'inf', delay: 0, speed: 1, stopAfterRange: true, scroll: true })
  assert.deepEqual(g.bookmarks, [{ key: '2:255', at: 5 }])
  assert.deepEqual(g.recent.map((r) => [r.surah, r.page, r.at]), [[3, 50, 0]])
})

test('recent places: newest first, one per Surah, at most six', () => {
  const p = createPrefs(fake())
  for (let s = 1; s <= 8; s++) p.addRecent({ surah: s, verse: 1, page: s, surahName: `S${s}` })
  p.addRecent({ surah: 5, verse: 9, page: 77 })
  const r = p.get().recent
  assert.equal(r.length, 6)
  assert.deepEqual([r[0].surah, r[0].verse, r[0].page], [5, 9, 77])
  assert.deepEqual(r.map((x) => x.surah), [5, 8, 7, 6, 4, 3])
})

test('bookmarks toggle on and off, only for real verse keys', () => {
  const st = fake()
  const p = createPrefs(st)
  assert.equal(p.toggleBookmark('2:255'), true)
  assert.equal(p.toggleBookmark('nonsense'), false)
  assert.deepEqual(p.get().bookmarks.map((b) => b.key), ['2:255'])
  assert.equal(createPrefs(st).get().bookmarks.length, 1)
  assert.equal(p.toggleBookmark('2:255'), false)
  assert.deepEqual(p.get().bookmarks, [])
})

test('weak verses: recite-from-memory adds verses with mistakes and removes verses recited cleanly', () => {
  const store = new Map(); const ls = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
  const p = createPrefs(ls)
  p.recordMemory({ weak: ['2:1', '2:2', 'bad'], clean: [] })
  assert.deepEqual(p.get().weak.map((w) => w.key).sort(), ['2:1', '2:2'])
  p.recordMemory({ weak: ['2:3'], clean: ['2:1'] })
  assert.deepEqual(p.get().weak.map((w) => w.key).sort(), ['2:2', '2:3'])
  p.clearWeak('2:2')
  assert.deepEqual(p.get().weak.map((w) => w.key), ['2:3'])
  assert.deepEqual(createPrefs(ls).get().weak.map((w) => w.key), ['2:3'], 'kept after reload')
})
