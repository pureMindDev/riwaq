import test from 'node:test'
import assert from 'node:assert/strict'
import { createPrefs, PREFS_KEY } from './prefs.js'

const fake = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }

test('defaults, and settings survive a reload', () => {
  const st = fake()
  const a = createPrefs(st)
  assert.deepEqual(a.get(), { reciterId: null, repeat: 1, autoAdvance: true, lastPosition: null, readerView: 'mushaf', readerWidth: 'comfortable', readerDock: null, readerTheme: 'emerald' })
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
  assert.deepEqual(createPrefs(st).get(), { reciterId: null, repeat: 1, autoAdvance: true, lastPosition: null, readerView: 'mushaf', readerWidth: 'comfortable', readerDock: null, readerTheme: 'emerald' })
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
