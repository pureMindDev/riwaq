import { asyncHandler } from '../utils/asyncHandler.js'
import { intParam } from '../utils/validate.js'
import { describeReciters } from '../utils/reciters.js'

export const quranController = ({ quran, mushaf }) => ({
  // The reader's own bundled data: always available, needs no provider and no account.
  readerIndex: asyncHandler(async (_req, res) => res.json(mushaf.index())),
  readerPage: asyncHandler(async (req, res) => res.json(mushaf.page(intParam(req.params.n, 'Page', { max: 604 })))),
  readerLocate: asyncHandler(async (req, res) => res.json(mushaf.locate(intParam(req.query.surah, 'Surah', { max: 114 }), intParam(req.query.verse, 'verse', { max: 286 })))),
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
