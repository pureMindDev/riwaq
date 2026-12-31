// The ONLY file that talks to the Quran Foundation Content API.
// Docs: https://api-docs.quran.com/docs/quickstart/
//
// Terms note: we do not store Qur'an content. Only the OAuth token is kept
// in memory (it lasts about an hour).
import { AppError } from '../utils/AppError.js'
import { cleanTranslation, parseTajweed, tafsirParagraphs } from '../utils/quranContent.js'

const USER_AGENT = 'DigitalTahfidh/0.1' // a default Python/urllib UA is blocked by the API
const PER_PAGE = 50
const TOKEN_SAFETY_MS = 60_000

export function createQuranService({ config, fetchImpl = fetch, now = Date.now }) {
  const qf = config.qf
  const configured = Boolean(qf.clientId && qf.clientSecret)
  let token = null // { value, expiresAt }

  function bad() {
    return new AppError('PROVIDER_BAD_RESPONSE', 'Unexpected response from the provider.', 502)
  }

  function guard() {
    if (!configured) {
      throw new AppError('PROVIDER_NOT_CONFIGURED', "The Qur'an provider is not configured on the server yet.", 503)
    }
  }

  async function timedFetch(url, options) {
    try {
      return await fetchImpl(url, { ...options, signal: AbortSignal.timeout(qf.timeoutMs) })
    } catch {
      throw new AppError('PROVIDER_UNREACHABLE', "Could not reach the Qur'an provider.", 502)
    }
  }

  async function getToken(force = false) {
    if (!force && token && token.expiresAt - TOKEN_SAFETY_MS > now()) return token.value
    const basic = Buffer.from(`${qf.clientId}:${qf.clientSecret}`).toString('base64')
    const res = await timedFetch(`${qf.authUrl}/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: 'grant_type=client_credentials&scope=content',
    })
    if (!res.ok) {
      throw new AppError('PROVIDER_AUTH', "The Qur'an provider rejected our credentials.", 502)
    }
    let json
    try {
      json = await res.json()
    } catch {
      throw bad()
    }
    if (!json.access_token) throw bad()
    token = { value: json.access_token, expiresAt: now() + (json.expires_in || 3600) * 1000 }
    return token.value
  }

  // One authenticated GET. On 401 we fetch a fresh token and retry once.
  async function get(path, params = {}, retried = false) {
    guard()
    const url = new URL(`${qf.apiUrl}/content/api/v4${path}`)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
    const accessToken = await getToken()
    const res = await timedFetch(url, {
      headers: {
        'x-auth-token': accessToken,
        'x-client-id': qf.clientId,
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    })
    if (res.status === 401 && !retried) {
      token = null
      return get(path, params, true)
    }
    if (res.status === 404) throw new AppError('NOT_FOUND', 'The provider has no data for this request.', 404)
    if (res.status === 429) throw new AppError('PROVIDER_RATE_LIMITED', 'The provider is busy. Please try again shortly.', 503)
    if (res.status === 401 || res.status === 403) {
      throw new AppError('PROVIDER_FORBIDDEN', 'The provider denied access for this request.', 502)
    }
    if (!res.ok) throw new AppError('PROVIDER_ERROR', "The Qur'an provider had a problem.", 502)
    try {
      return await res.json()
    } catch {
      throw bad()
    }
  }

  // Walks every page of a paginated list.
  async function getAllPages(path, params, listKey) {
    const all = []
    for (let page = 1; page <= 20; page++) {
      const json = await get(path, { ...params, per_page: PER_PAGE, page })
      if (!Array.isArray(json[listKey])) throw bad()
      all.push(...json[listKey])
      if (!json.pagination?.next_page) return all
    }
    throw bad()
  }

  function toChapter(c) {
    if (!c || typeof c.id !== 'number' || typeof c.verses_count !== 'number') throw bad()
    return {
      id: c.id,
      nameSimple: c.name_simple,
      nameArabic: c.name_arabic,
      translatedName: c.translated_name?.name ?? null,
      versesCount: c.verses_count,
      revelationPlace: c.revelation_place ?? null,
    }
  }

  function resolveAudioUrl(url) {
    if (typeof url !== 'string' || !url) throw bad()
    if (/^https?:\/\//i.test(url)) return url
    if (url.startsWith('//')) return `https:${url}`
    return new URL(url, qf.audioBaseUrl).toString()
  }

  // Short in-memory cache for Surah/Juz METADATA only (never verse text or audio).
  const cache = new Map()
  async function cached(key, load) {
    const ttl = (qf.metadataCacheSeconds ?? 0) * 1000
    const hit = cache.get(key)
    if (ttl > 0 && hit && hit.expires > now()) return hit.value
    const value = await load()
    if (ttl > 0) cache.set(key, { value, expires: now() + ttl })
    return value
  }

  const service = {
    configured,
    environment: qf.environment,

    listChapters: () =>
      cached('chapters', async () => {
        const json = await get('/chapters')
        if (!Array.isArray(json.chapters)) throw bad()
        return json.chapters.map(toChapter)
      }),

    getChapter: (id) =>
      cached(`chapter:${id}`, async () => {
        const json = await get(`/chapters/${id}`)
        if (!json.chapter) throw bad()
        return toChapter(json.chapter)
      }),

    // Which verses belong to each Juz: [{ juz, ranges: [{ surah, from, to }] }]
    listJuzs: () =>
      cached('juzs', async () => {
        const json = await get('/juzs')
        if (!Array.isArray(json.juzs)) throw bad()
        return json.juzs
          .map((j) => {
            if (typeof j.juz_number !== 'number' || !j.verse_mapping || typeof j.verse_mapping !== 'object') throw bad()
            const ranges = Object.entries(j.verse_mapping).map(([surah, range]) => {
              const m = /^(\d+)-(\d+)$/.exec(String(range))
              if (!m || !/^\d+$/.test(surah)) throw bad()
              return { surah: Number(surah), from: Number(m[1]), to: Number(m[2]) }
            })
            return { juz: j.juz_number, ranges: ranges.sort((a, b) => a.surah - b.surah || a.from - b.from) }
          })
          .sort((a, b) => a.juz - b.juz)
      }),

    // Which verses are on a page of the Madinah Mushaf (1 to 604): { page, ranges: [{ surah, from, to }] }
    getPage: (page) =>
      cached(`page:${page}`, async () => {
        const raw = await getAllPages(`/verses/by_page/${page}`, {}, 'verses')
        const by = new Map()
        for (const v of raw) {
          const m = /^(\d+):(\d+)$/.exec(String(v?.verse_key))
          if (!m) throw bad()
          const s = Number(m[1])
          const n = Number(m[2])
          const r = by.get(s) || { surah: s, from: n, to: n }
          r.from = Math.min(r.from, n)
          r.to = Math.max(r.to, n)
          by.set(s, r)
        }
        if (by.size === 0) throw new AppError('NOT_FOUND', 'The provider has no data for this page.', 404)
        return { page, ranges: [...by.values()].sort((a, b) => a.surah - b.surah) }
      }),

    // One real Madinah Mushaf page, line by line (QCF V1 glyph set): { page, fontPage, juz, lines: [{ line, surahStart?, words: [...] }], verses }.
    // Follows the Quran Foundation "Page Layout" guide: verses/by_page with words=true and word_fields incl. line_number and code_v1.
    // The data has NO lines for Surah headings or the Bismillah, so the page shows those itself. NOT verified against a live account.
    getMushafPage: (page) =>
      cached(`mushaf:${page}`, async () => {
        const raw = await getAllPages(`/verses/by_page/${page}`, {
          words: 'true',
          word_fields: 'code_v1,v1_page,page_number,line_number,text_uthmani,verse_key,position,char_type_name',
        }, 'verses')
        const byLine = new Map()
        const verses = []
        let fontPage = null
        let juz
        for (const v of raw) {
          const m = /^(\d+):(\d+)$/.exec(String(v?.verse_key))
          if (!m || !Array.isArray(v.words)) throw bad()
          let onPage = 0
          for (const w of v.words) {
            if (!w || typeof w !== 'object') throw bad()
            if (w.page_number !== page) continue // a verse that runs over a page break lists all its words: keep only this page's
            if (!Number.isInteger(w.line_number) || w.line_number < 1 || w.line_number > 16 || !Number.isInteger(w.position)
              || typeof w.code_v1 !== 'string' || !w.code_v1 || typeof w.text_uthmani !== 'string') throw bad()
            if (fontPage === null && Number.isInteger(w.v1_page) && w.v1_page >= 1 && w.v1_page <= 604) fontPage = w.v1_page
            const line = byLine.get(w.line_number) || { line: w.line_number, words: [] }
            line.words.push({ verseKey: v.verse_key, position: w.position, type: w.char_type_name === 'end' ? 'end' : 'word', glyph: w.code_v1, text: w.text_uthmani })
            byLine.set(w.line_number, line)
            onPage++
          }
          if (onPage > 0) {
            verses.push({ verseKey: v.verse_key, surah: Number(m[1]), verse: Number(m[2]) })
            if (juz === undefined && Number.isInteger(v.juz_number) && v.juz_number > 0) juz = v.juz_number
          }
        }
        if (byLine.size === 0) throw new AppError('NOT_FOUND', 'The provider has no line layout for this page.', 404)
        const lines = [...byLine.values()].sort((a, b) => a.line - b.line)
        for (const l of lines) {
          const f = l.words[0]
          if (f.type === 'word' && f.position === 1 && /:1$/.test(f.verseKey)) l.surahStart = Number(f.verseKey.split(':')[0])
        }
        return { page, fontPage: fontPage ?? page, juz, lines, verses }
      }),

    // Returns verses in [from, to]. Never substitutes or pads missing verses.
    async getVerses(chapterId, from, to) {
      const chapter = await service.getChapter(chapterId)
      const start = from ?? 1
      const end = to ?? chapter.versesCount
      if (start > end || end > chapter.versesCount) {
        throw new AppError('INVALID_RANGE', `This Surah has ${chapter.versesCount} verses.`, 400)
      }
      const raw = await getAllPages(`/verses/by_chapter/${chapterId}`, { fields: 'text_uthmani', words: 'false' }, 'verses')
      const verses = raw
        .map((v) => {
          if (typeof v.verse_number !== 'number' || typeof v.verse_key !== 'string' || typeof v.text_uthmani !== 'string') {
            throw bad()
          }
          // Where the verse sits in the Mushaf. Passed on only when the provider gives a real number; never guessed.
          const n = (x) => (Number.isInteger(x) && x > 0 ? x : undefined)
          return {
            verseKey: v.verse_key, verseNumber: v.verse_number, textUthmani: v.text_uthmani,
            page: n(v.page_number), juz: n(v.juz_number), hizb: n(v.hizb_number), rub: n(v.rub_el_hizb_number), ruku: n(v.ruku_number),
          }
        })
        .filter((v) => v.verseNumber >= start && v.verseNumber <= end)
        .sort((a, b) => a.verseNumber - b.verseNumber)
      if (verses.length === 0) {
        throw new AppError('CONTENT_UNAVAILABLE', 'The provider has no text for this Surah in the current environment.', 404)
      }
      if (verses.length !== end - start + 1) {
        throw new AppError('CONTENT_INCOMPLETE', 'The provider returned an incomplete set of verses.', 502)
      }
      return { chapter, verses }
    },

    // ---- Translations, tafsir and Tajweed colours. Shapes follow the published docs and are NOT verified against a live account.
    // Nothing here is stored: translation and tafsir text is passed through (reduced to plain text) and never cached.
    listTranslations: () =>
      cached('translations', async () => {
        const json = await get('/resources/translations')
        if (!Array.isArray(json.translations)) throw bad()
        return json.translations
          .filter((t) => Number.isInteger(t?.id) && t.name)
          .map((t) => ({ id: t.id, name: String(t.name), author: t.author_name ?? null, language: t.language_name ?? null }))
      }),

    listTafsirs: () =>
      cached('tafsirs', async () => {
        const json = await get('/resources/tafsirs')
        if (!Array.isArray(json.tafsirs)) throw bad()
        return json.tafsirs
          .filter((t) => Number.isInteger(t?.id) && t.name)
          .map((t) => ({ id: t.id, name: String(t.name), author: t.author_name ?? null, language: t.language_name ?? null }))
      }),

    // Per verse of one Mushaf page: the chosen translation (plain text) and/or the Tajweed-coloured text (segments).
    async getPageContent(page, { translationId, tajweed = false } = {}) {
      const params = {}
      if (translationId) params.translations = translationId
      if (tajweed) params.fields = 'text_uthmani_tajweed'
      const raw = await getAllPages(`/verses/by_page/${page}`, params, 'verses')
      const verses = raw.map((v) => {
        if (typeof v?.verse_key !== 'string' || !/^\d+:\d+$/.test(v.verse_key)) throw bad()
        const out = { verseKey: v.verse_key }
        if (translationId) {
          const t = Array.isArray(v.translations) ? (v.translations.find((x) => x.resource_id === translationId || x.id === translationId) ?? v.translations[0]) : null
          out.translation = t ? cleanTranslation(t.text) : null
        }
        if (tajweed) out.tajweed = typeof v.text_uthmani_tajweed === 'string' ? parseTajweed(v.text_uthmani_tajweed) : null
        return out
      })
      if (verses.length === 0) throw new AppError('NOT_FOUND', 'The provider has no data for this page.', 404)
      return { page, verses }
    },

    // The tafsir for one verse: { verseKey, id, name, paragraphs }
    async getTafsir(verseKey, tafsirId) {
      if (!/^\d+:\d+$/.test(verseKey)) throw new AppError('INVALID_PARAMETER', 'Unknown verse.', 400)
      const json = await get(`/tafsirs/${tafsirId}/by_ayah/${verseKey}`)
      const t = json.tafsir
      if (!t || typeof t.text !== 'string') throw bad()
      return { verseKey, id: tafsirId, name: String(t.resource_name ?? ''), paragraphs: tafsirParagraphs(t.text) }
    },

    async listReciters() {
      const json = await get('/resources/recitations')
      if (!Array.isArray(json.recitations)) throw bad()
      return json.recitations.map((r) => {
        if (typeof r.id !== 'number' || !r.reciter_name) throw bad()
        return { id: r.id, name: r.reciter_name, style: r.style ?? null }
      })
    },

    // WHOLE-SURAH reciters: a different catalogue from the verse-by-verse one above, with its own ids.
    // Used only by the diagnostic script for now. Field names follow the published docs and are NOT verified against a live account.
    async listChapterReciters() {
      const json = await get('/resources/chapter_reciters')
      if (!Array.isArray(json.reciters)) throw bad()
      return json.reciters.map((r) => {
        if (typeof r.id !== 'number' || !r.name) throw bad()
        return { id: r.id, name: r.name, style: r.style?.name ?? null, personId: r.reciter_id ?? null }
      })
    },

    // Raw JSON of one provider path, for diagnostics only (never used to build pages).
    probe: (path, params) => get(path, params),

    async getChapterAudio(chapterId, recitationId) {
      const raw = await getAllPages(`/recitations/${recitationId}/by_chapter/${chapterId}`, {}, 'audio_files')
      if (raw.length === 0) {
        throw new AppError('CONTENT_UNAVAILABLE', 'No audio is available for this Surah and reciter.', 404)
      }
      return raw.map((a) => {
        if (typeof a.verse_key !== 'string') throw bad()
        return { verseKey: a.verse_key, url: resolveAudioUrl(a.url) }
      })
    },
  }
  return service
}
