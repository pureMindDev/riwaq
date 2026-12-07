// The in-process AI checker: HisnLabs Tajweed v2 (ONNX, CPU) running inside this Node server, with the same interface as the
// HTTP letter engine (available, healthy, check, checkPassage), so the rest of the app does not know the difference.
//
// EXPERIMENTAL. Not yet validated on real learners or against teachers (docs/TAJWEED_POC.md). Audio is decoded and analysed in
// memory and never stored. Differences from the Python engine: no articulation (sifat) hints (the ONNX file has no sifat heads), and
// a letter check only says match / miss / none.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AppError } from '../../utils/AppError.js'
import { LETTERS } from '../../config/foundationCurriculum.js'
import { decodeAudio, rms, splitAtPauses } from './audio.js'
import { judgePassage } from './compare.js'
import { loadTajweedModel } from './session.js'

const data = (n) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/tajweed/${n}`, import.meta.url)), 'utf8'))
const MAX_AYAT = 40, MAX_SECONDS = 180, MAX_LETTER_SECONDS = 8, MIN_SECONDS = 0.15, MIN_RMS = 0.003

export function createLocalEngine({ config, model: injected, decode = decodeAudio, refs, letters } = {}) {
  const { enabled, modelPath, configPath, threads } = config.localEngine
  const hasFiles = enabled && existsSync(modelPath) && existsSync(configPath)
  const available = Boolean(injected) || hasFiles
  let loading = null, queue = Promise.resolve()
  let REFS = refs, LET = letters
  const getRefs = () => (REFS ??= data('references.json'))
  const getLetters = () => (LET ??= data('letters.json'))
  const charById = new Map(LETTERS.map((l) => [l.id, l.char]))

  const getModel = () => injected ? Promise.resolve(injected) : (loading ??= loadTajweedModel({ modelPath, configPath, threads }).catch((e) => { loading = null; throw e }))
  // one recording at a time: each needs a CPU core for a second or two, and a small server should not be flooded
  const hear = (audio) => { const run = queue.then(async () => (await getModel()).hear(audio)); queue = run.catch(() => {}); return run }

  async function listen(audio, maxSeconds) {
    const seconds = audio.length / 16000
    if (seconds > maxSeconds) throw new AppError('INVALID_AUDIO', `That recording is longer than ${maxSeconds} seconds.`, 400)
    if (seconds < MIN_SECONDS || rms(audio) < MIN_RMS) return null // silence
    const texts = []
    for (const part of splitAtPauses(audio)) texts.push((await hear(part)).text)
    return texts.join('')
  }
  const decodeOrThrow = async (buf) => {
    try { return await decode(buf) } catch { throw new AppError('INVALID_AUDIO', 'That recording could not be used.', 400) }
  }
  const failed = (e) => {
    if (e instanceof AppError) throw e
    console.warn('[local-engine]', e?.message)
    throw new AppError('LETTER_ENGINE_ERROR', 'The AI checker had a problem. Try again in a moment.', 502)
  }

  return {
    kind: 'local', available,
    async healthy() { if (!available) return false; try { await getModel(); return true } catch { return false } },

    async checkPassage(surah, from, to, audio) {
      if (!available) throw new AppError('LETTER_ENGINE_NOT_CONFIGURED', 'The AI checker is not available yet.', 501)
      const R = getRefs()
      if (!Number.isInteger(surah) || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to - from + 1 > MAX_AYAT) throw new AppError('INVALID_AUDIO', 'That recording could not be used, or the verses are not valid for this surah.', 400)
      const verses = []
      for (let a = from; a <= to; a++) { const r = R[`${surah}:${a}`]; if (!r) throw new AppError('INVALID_AUDIO', 'That recording could not be used, or the verses are not valid for this surah.', 400); verses.push({ aya: a, ...r }) }
      try {
        const pcm = await decodeOrThrow(audio)
        const text = await listen(pcm, MAX_SECONDS)
        const j = judgePassage(verses, text ?? '')
        return { reliable: j.reliable, reason: j.reason, words: j.words }
      } catch (e) { failed(e) }
    },

    async check(letterId, audio) {
      if (!available) throw new AppError('LETTER_ENGINE_NOT_CONFIGURED', 'The AI letter check is not available yet.', 501)
      const char = charById.get(letterId)
      if (!char) throw new AppError('NOT_FOUND', 'Unknown letter.', 404)
      const L = getLetters(), expected = L[char]
      try {
        const pcm = await decodeOrThrow(audio)
        const text = await listen(pcm, MAX_LETTER_SECONDS)
        const consonants = new Set(Object.values(L))
        const heard = [...(text ?? '')].find((c) => consonants.has(c)) ?? ''
        const result = !heard ? 'none' : heard === expected ? 'match' : 'miss'
        return { result, expected, heard, hints: [], experimental: true }
      } catch (e) { failed(e) }
    },
  }
}
