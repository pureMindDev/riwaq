// What the phone player does when a verse finishes. Pure, so every rule can be tested without audio.
//
//   repeatAyah        extra plays of each verse: 0 (none), 1, 3, 5, 11, 19, or Infinity
//   repeatRange       extra passes over the chosen range: the same choices
//   stopAfterRange    when the range (and its repeats) are done: stop, or carry on with the verses after it
//   delay             a pause before the next thing: milliseconds, or 'verse' = as long as the verse just heard (repeat-after-me)
//
// "verseDone" counts plays of this verse completed so far (1 right after the first play ends); "passDone" counts passes of the range
// completed so far. The caller keeps both and resets them as the result says.

export const REPEAT_CHOICES = [0, 1, 3, 5, 11, 19, Infinity]
export const DELAY_CHOICES = [0, 1000, 2000, 3000, 5000, 'verse']
export const SPEED_CHOICES = [
  { key: 'slower', label: 'Slower', rate: 0.75 },
  { key: 'normal', label: 'Normal', rate: 1 },
  { key: 'faster', label: 'Faster', rate: 1.25 },
]

export const repeatLabel = (n) => (n === 0 ? 'None' : n === Infinity ? 'Until I stop' : n === 1 ? '1 more time' : `${n} more times`)
export const delayLabel = (d) => (d === 0 ? 'None' : d === 'verse' ? 'As long as the verse' : `${d / 1000} second${d === 1000 ? '' : 's'}`)

export function nextStep({ key, nextKey, range, verseDone, passDone, repeatAyah = 0, repeatRange = 0, stopAfterRange = false, autoAdvance = true }) {
  // 1. Repeat this verse
  if (repeatAyah === Infinity || verseDone <= repeatAyah) return { type: 'replay' }
  // 2. At the end of a range: repeat the range, then stop or carry on
  if (range && key === range.to) {
    if (repeatRange === Infinity || passDone + 1 <= repeatRange) return { type: 'loop', key: range.from }
    if (stopAfterRange || !nextKey) return { type: 'stop' }
    return { type: 'advance', key: nextKey, leaveRange: true }
  }
  // 3. Otherwise carry on to the next verse (if the learner wants that and there is one)
  if (!autoAdvance || !nextKey) return { type: 'stop' }
  return { type: 'advance', key: nextKey }
}

// How long to wait before acting on a step. 'verse' means the length of the verse just played (seconds).
export function delayFor(delay, verseSeconds) {
  if (delay === 'verse') return Number.isFinite(verseSeconds) && verseSeconds > 0 ? Math.round(verseSeconds * 1000) : 0
  return Number.isFinite(delay) && delay > 0 ? delay : 0
}

// Settings are stored as text for "until I stop" ('inf'), because JSON cannot hold Infinity.
export const repeatValue = (stored) => (stored === 'inf' ? Infinity : stored)
export const repeatStored = (n) => (n === Infinity ? 'inf' : n)
