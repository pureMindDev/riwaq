import { asyncHandler } from '../utils/asyncHandler.js'
import { AppError } from '../utils/AppError.js'
import { intParam } from '../utils/validate.js'

// Practice mode on the Recitation Check page: the Muallim listens and answers, but nothing is saved.
const LIVE_MAX_BYTES = 2_500_000 // about 90 seconds of phone audio; live checking is for the recitation as it happens, not for long files
const inFlight = new Set() // learners with a live check running: one at a time each, so a slow model is never queued up

export const recitationController = ({ recitation, engine }) => ({
  // Live check: the browser sends the recording so far every few seconds; the answer marks the words reached so far and leaves the rest "not reached".
  live: asyncHandler(async (req, res) => {
    if (!engine.available) throw new AppError('MUALLIM_UNAVAILABLE', 'The Muallim is not available yet: no recognition service is connected to this site.', 501)
    const surah = intParam(req.query.surah, 'surah', { max: 114 })
    const from = intParam(req.query.from, 'from', { max: 286 })
    const to = intParam(req.query.to, 'to', { max: 286 })
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError('INVALID_AUDIO', 'Send the recording as the request body.', 400)
    if (req.body.length > LIVE_MAX_BYTES) throw new AppError('INVALID_AUDIO', 'Live checking stops after about a minute and a half. Press Stop to get the full result.', 413)
    const who = String(req.user?.id ?? req.ip)
    if (inFlight.has(who)) throw new AppError('BUSY', 'The previous check is still running.', 429)
    inFlight.add(who)
    try {
      res.json(await recitation.practise(surah, from, to, req.body, req.get('content-type')))
    } finally {
      inFlight.delete(who)
    }
  }),

  analyze: asyncHandler(async (req, res) => {
    if (!engine.available) throw new AppError('MUALLIM_UNAVAILABLE', 'The Muallim is not available yet: no recognition service is connected to this site.', 501)
    const surah = intParam(req.query.surah, 'surah', { max: 114 })
    const from = intParam(req.query.from, 'from', { max: 286 })
    const to = intParam(req.query.to, 'to', { max: 286 })
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError('INVALID_AUDIO', 'Send the recording as the request body.', 400)
    res.json(await recitation.practise(surah, from, to, req.body, req.get('content-type')))
  }),
})
