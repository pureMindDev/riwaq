// "View by" sections for the phone reader: Surah, Page, Juz, Hizb and Ruku'. Pure, so it can be tested without a browser.
// Every section is a stretch of verses (from a verse key to a verse key) worked out from where the sections BEGIN, which the
// server's bundled data gives (see docs/READER.md). Nothing is guessed. Page is special: it is simply one Mushaf page.

export const SCOPE_KINDS = [
  { key: 'surah', label: 'Surah' },
  { key: 'page', label: 'Page' },
  { key: 'juz', label: 'Juz' },
  { key: 'hizb', label: 'Hizb' },
  { key: 'ruku', label: 'Ruku’' },
]
export const SCOPE_KEYS = SCOPE_KINDS.map((k) => k.key)

// index: the reader index from the server ({ pages, surahs, juzs, hizbs, rukus? }); order: createOrder(index.surahs).
export function createScopes(index, order) {
  const last = index.surahs[index.surahs.length - 1]
  const lastKey = `${last.id}:${last.versesCount}`
  const lists = {
    surah: index.surahs.map((s) => ({ id: s.id, key: `${s.id}:1`, startPage: s.startPage })),
    juz: index.juzs.map((j) => ({ id: j.juz, key: `${j.surah}:${j.verse}`, startPage: j.startPage })),
    hizb: index.hizbs.map((h) => ({ id: h.hizb, key: `${h.surah}:${h.verse}`, startPage: h.startPage })),
    ruku: Array.isArray(index.rukus) && index.rukus.length ? index.rukus.map((r) => ({ id: r.ruku, key: `${r.surah}:${r.verse}`, startPage: r.startPage })) : null,
  }
  const at = {}
  for (const k of Object.keys(lists)) if (lists[k]) at[k] = lists[k].map((u) => order.indexOf(...u.key.split(':').map(Number)))

  const available = (kind) => kind === 'page' || Boolean(lists[kind])
  const count = (kind) => (kind === 'page' ? index.pages : lists[kind]?.length ?? 0)

  // The verses of one section. For a Page, from/to are null: the page itself says which verses it holds.
  function range(kind, id) {
    if (!Number.isInteger(id) || id < 1 || id > count(kind)) return null
    if (kind === 'page') return { kind, id, from: null, to: null, startPage: id }
    const list = lists[kind]
    const u = list[id - 1]
    const to = id < list.length ? order.step(list[id].key, -1) : lastKey
    return { kind, id, from: u.key, to, startPage: u.startPage }
  }

  // The section (its number) a verse belongs to. For Page the caller says which page it is on.
  function unitOf(kind, verseKey, page) {
    if (kind === 'page') return Number.isInteger(page) ? page : null
    const p = order.parse(verseKey)
    if (!p || !at[kind]) return null
    const i = order.indexOf(p.surah, p.verse)
    let lo = 0
    let hi = at[kind].length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (at[kind][mid] <= i) lo = mid; else hi = mid - 1 }
    return lo + 1
  }

  const label = (kind, id) => `${SCOPE_KINDS.find((k) => k.key === kind)?.label || kind} ${id}`
  const neighbour = (kind, id, delta) => { const n = id + delta; return n >= 1 && n <= count(kind) ? n : null }
  return { available, count, range, unitOf, label, neighbour }
}

// Is a verse inside a section's stretch (inclusive)? A Page has no stretch: everything on it counts.
export const inRange = (order, r, key) => !r || r.from === null || (order.compare(key, r.from) >= 0 && order.compare(key, r.to) <= 0)
