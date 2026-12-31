import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { intParam } from '../utils/validate.js'
import { describeReciters } from '../utils/reciters.js'

export const quranController = ({ quran, mushaf }) => ({
  // The reader's own bundled data: always available, needs no provider and no account.
  readerIndex: asyncHandler(async (_req, res) => res.json(mushaf.index())),
  readerPage: asyncHandler(async (req, res) => res.json(mushaf.page(intParam(req.params.n, 'Page', { max: 604 })))),
  readerLocate: asyncHandler(async (req, res) => res.json(mushaf.locate(intParam(req.query.surah, 'Surah', { max: 114 }), intParam(req.query.verse, 'verse', { max: 286 })))),
  readerResources: asyncHandler(async (_req, res) => {
    const [translations, tafsirs] = await Promise.all([quran.listTranslations(), quran.listTafsirs()])
    res.json({ translations, tafsirs })
  }),
  readerContent: asyncHandler(async (req, res) => {
    const page = intParam(req.params.n, 'Page', { max: 604 })
    const translationId = intParam(req.query.translation, 'translation', { optional: true, max: 100000 })
    const tajweed = req.query.tajweed === '1'
    if (!translationId && !tajweed) return res.json({ page, verses: [] })
    res.json(await quran.getPageContent(page, { translationId, tajweed }))
  }),
  readerTafsir: asyncHandler(async (req, res) => {
    const key = String(req.query.verse || '')
    const { surah, verse } = (/^(\d{1,3}):(\d{1,3})$/.exec(key) && { surah: Number(key.split(':')[0]), verse: Number(key.split(':')[1]) }) || {}
    if (!surah || surah > 114) throw new AppError('INVALID_PARAMETER', 'Unknown verse.', 400)
    mushaf.locate(surah, verse) // validates the verse exists
    res.json(await quran.getTafsir(key, intParam(req.query.id, 'tafsir', { max: 100000 })))
  }),
  chapters: asyncHandler(async (_req, res) => res.json({ chapters: await quran.listChapters() })),
  chapter: asyncHandler(async (req, res) => res.json({ chapter: await quran.getChapter(intParam(req.params.id, 'Surah', { max: 114 })) })),
  verses: asyncHandler(async (req, res) => {
    const id = intParam(req.params.id, 'Surah', { max: 114 })
    const from = intParam(req.query.from, 'from', { optional: true, max: 286 })
    const to = intParam(req.query.to, 'to', { optional: true, max: 286 })
    res.json(await quran.getVerses(id, from, to))
  }),
  audio: asyncHandler(async (req, res) => {
    const id = intParam(req.params.id, 'Surah', { max: 114 })
    const reciter = intParam(req.query.reciter, 'reciter', { max: 1000000 })
    res.json({ reciterId: reciter, audio: await quran.getChapterAudio(id, reciter) })
  }),
  reciters: asyncHandler(async (_req, res) => res.json(describeReciters(await quran.listReciters()))),
  page: asyncHandler(async (req, res) => res.json(await quran.getPage(intParam(req.params.n, 'Page', { max: 604 })))),
  mushafPage: asyncHandler(async (req, res) => res.json(await quran.getMushafPage(intParam(req.params.n, 'Page', { max: 604 })))),
  juzs: asyncHandler(async (_req, res) => res.json({ juzs: await quran.listJuzs() })),
})
