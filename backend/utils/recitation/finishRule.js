// Can a revision be finished with this recitation? A recitation that passed always can. One with a few slips can (it comes back sooner),
// but one with MANY mistakes cannot: the learner has to recite again. The AI checker lists several sound-level notes for one bad word, so
// we count distinct WORDS with a correction, not notes.
export const MAX_BAD_SHARE = 0.15

export function finishCheck(sub) {
  if (sub.verdict === 'unclear') return { ok: false, reason: 'unclear', badWords: 0, limit: 0 }
  if (sub.passed) return { ok: true, badWords: 0, limit: 0 }
  const badWords = new Set((sub.corrections || []).map((c) => c.word)).size
  const limit = Math.max(1, Math.floor((sub.wordCount || 0) * MAX_BAD_SHARE))
  return { ok: badWords <= limit, reason: badWords <= limit ? null : 'too_many_errors', badWords, limit }
}

/** easy: passed. moderate: one bad word. difficult: more. */
export const ratingFor = (sub) => (sub.passed ? 'easy' : finishCheck(sub).badWords <= 1 ? 'moderate' : 'difficult')
