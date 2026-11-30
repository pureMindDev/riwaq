// The "Mu'allim" (teacher and student repetition) recording of Sheikh Muhammad Siddiq Al-Minshawi.
//
// Where it comes from: ONLY the Quran Foundation recitation catalogue (the same licensed source as every other reciter on the
// site). The Quran Foundation lists a recitation style called "muallim"; Quran.com is reported to list this reciter as
// "Mohamed Siddiq al-Minshawi (Kids repeat)". Whether YOUR API account serves it cannot be known in advance (prelive serves little),
// so the site asks the catalogue and shows the recitation only if it is really there.
// Copies on archive.org were NOT used: they carry no licence or permission statement.
export const MINSHAWI_MUALLIM = {
  key: 'minshawi-muallim',
  name: 'Sheikh Muhammad Siddiq Al-Minshawi: Mu’allim (teacher and student repetition)',
  description: 'The Sheikh recites an ayah in his mature voice, then a young student repeats the same words straight after, so you can follow, repeat and memorise with them.',
}

const isMinshawi = (r) => /min?sha?w[iy]/i.test(`${r.name}`)
const isMuallim = (r) => /mu\W?allim|muallim|teacher|kids?|child|repeat/i.test(`${r.style || ''} ${r.name}`)

// reciters: [{ id, name, style }] from the provider. Returns the matching recitations and, when none match, an honest
// "not available" entry (never a made-up recording).
export function minshawiMuallimFrom(reciters) {
  const found = (reciters || []).filter((r) => isMinshawi(r) && isMuallim(r))
  return {
    available: found.length > 0,
    recitations: found.map((r) => r.id),
    ...MINSHAWI_MUALLIM,
  }
}

// Adds a clear description to those reciters, leaves every other reciter untouched.
export function describeReciters(reciters) {
  const featured = minshawiMuallimFrom(reciters)
  const ids = new Set(featured.recitations)
  return {
    reciters: reciters.map((r) => (ids.has(r.id) ? { ...r, kind: 'muallim', description: MINSHAWI_MUALLIM.description } : r)),
    featured: [featured],
  }
}
