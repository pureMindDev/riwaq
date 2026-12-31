import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanTranslation, tafsirParagraphs, parseTajweed, decodeEntities } from '../utils/quranContent.js'

test('translation: footnote markers and tags are removed, entities decoded', () => {
  assert.equal(cleanTranslation('In the name of <i>God</i>, the Lord&nbsp;of all<sup foot_note=123>1</sup> &amp; more'), 'In the name of God, the Lord of all & more')
  assert.equal(cleanTranslation('<script>alert(1)</script>Hi'), 'alert(1)Hi') // tags go; the text is plain text and is only ever rendered as text
  assert.equal(cleanTranslation(null), '')
})
test('entities: numeric and unknown', () => {
  assert.equal(decodeEntities('&#65;&#x42;&bogus;&#0;'), 'AB&bogus;')
})
test('tafsir: block tags make paragraphs, no markup survives', () => {
  const p = tafsirParagraphs('<h2>Title</h2><p>First <b>para</b> &amp; text</p><p></p><p>Second<br>line</p><span class="arabic">نص</span>')
  assert.deepEqual(p, ['Title', 'First para & text', 'Second', 'line', 'نص'])
  assert.ok(p.every((x) => !/[<>]/.test(x)))
  assert.deepEqual(tafsirParagraphs(undefined), [])
  assert.ok(tafsirParagraphs('<p>x</p>'.repeat(500)).length <= 200)
})
test('tajweed: segments carry a safe class name; the verse-end marker is dropped', () => {
  const s = parseTajweed('قَالَ <tajweed class=madda_normal>ا</tajweed>للَّهُ <tajweed class="BAD CLASS!!">ن</tajweed> <span class=end>١</span>')
  assert.deepEqual(s.map((x) => x.c), [null, 'madda_normal', null])
  assert.equal(s.map((x) => x.t).join(''), 'قَالَ ا' + 'للَّهُ ن ')
  const evil = parseTajweed('<tajweed class=ghunnah onclick=alert(1)>x</tajweed><img src=x onerror=alert(1)>y')
  assert.deepEqual(evil.map((x) => x.c), ['ghunnah', null])
  assert.ok(evil.every((x) => !/[<>]/.test(x.t)))
  assert.deepEqual(parseTajweed(5), [])
})

// ---- through the service, against the MOCK provider (documented response shapes; NOT the live API)
import { createMockProvider, MOCK } from '../dev/mock-provider.js'
import { createQuranService } from '../services/quranFoundation.js'
const mockService = async () => {
  const mp = createMockProvider(); await new Promise((r) => mp.server.listen(0, r))
  const base = `http://localhost:${mp.server.address().port}`
  const quran = createQuranService({ config: { qf: { clientId: MOCK.clientId, clientSecret: MOCK.clientSecret, authUrl: base, apiUrl: base, audioBaseUrl: base + '/audio/', timeoutMs: 3000, metadataCacheSeconds: 0, environment: 'test' } } })
  return { quran, close: () => mp.server.close() }
}
test('service: resource lists, page content (translation + tajweed) and tafsir come back as plain data', async () => {
  const { quran, close } = await mockService()
  try {
    assert.deepEqual((await quran.listTranslations()).map((t) => t.id), [131, 20])
    assert.equal((await quran.listTafsirs())[0].name, 'Mock Tafsir')
    const c = await quran.getPageContent(1, { translationId: 131, tajweed: true })
    assert.equal(c.verses.length, 5)
    assert.equal(c.verses[0].translation, 'Placeholder translation of 1:1 with markup')
    assert.deepEqual(c.verses[0].tajweed.map((s) => s.c), [null, 'ghunnah', null])
    assert.ok(!JSON.stringify(c).includes('<'), 'no markup reaches the browser')
    const only = await quran.getPageContent(1, { tajweed: true })
    assert.ok(!('translation' in only.verses[0]))
    const t = await quran.getTafsir('2:255', 169)
    assert.deepEqual(t.paragraphs, ['Mock heading', 'Placeholder commentary for 2:255 & more.', 'Second paragraph.'])
    await assert.rejects(quran.getTafsir('bad', 169), /Unknown verse/)
    await assert.rejects(quran.getPageContent(2, { translationId: 131 }), /no data|NOT_FOUND|provider/i)
  } finally { close() }
})
