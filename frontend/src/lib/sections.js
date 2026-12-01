// Splits a Surah's verses into reading sections (by Mushaf page, Juz, Hizb, quarter or Ruku). Pure, so it can be tested.
// The numbers come from the Qur'an provider. A way of reading is offered only if EVERY verse has that number and it gives
// at least two sections; nothing is ever worked out by guessing.

export const KINDS = [
  { key: 'page', label: 'Page', field: 'page' },
  { key: 'juz', label: 'Juz', field: 'juz' },
  { key: 'hizb', label: 'Hizb', field: 'hizb' },
  { key: 'rub', label: 'Quarter', field: 'rub' },
  { key: 'ruku', label: 'Ruku’', field: 'ruku' },
]

export function sectionsOf(verses, kindKey) {
  const kind = KINDS.find((k) => k.key === kindKey)
  if (!kind || !verses?.length) return []
  const out = []
  for (const v of [...verses].sort((a, b) => a.verseNumber - b.verseNumber)) {
    const id = v[kind.field]
    if (!Number.isInteger(id)) return []
    const last = out[out.length - 1]
    if (last && last.id === id) last.to = v.verseNumber
    else out.push({ id, label: `${kind.label} ${id}`, from: v.verseNumber, to: v.verseNumber })
  }
  return out
}

export function availableKinds(verses) {
  return KINDS.filter((k) => sectionsOf(verses, k.key).length >= 2)
}

export function sectionFor(sections, verseNumber) {
  return sections.find((s) => verseNumber >= s.from && verseNumber <= s.to) || sections[0]
}

export const verseRange = (s) => (s.to > s.from ? `verses ${s.from} to ${s.to}` : `verse ${s.from}`)
