// Turns the provider's HTML-ish translation, tafsir and Tajweed text into plain data. The browser never receives provider HTML:
// everything is reduced to text (and, for Tajweed, to {t, c} segments whose class name passes a strict pattern).
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' }

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isInteger(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ''
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

const stripTags = (s) => s.replace(/<[^>]*>/g, '')

/** A translation: footnote markers go (`<sup foot_note=..>1</sup>`), every other tag is removed. */
export function cleanTranslation(html) {
  if (typeof html !== 'string') return ''
  const noNotes = html.replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
  return decodeEntities(stripTags(noNotes)).replace(/\s+/g, ' ').trim()
}

/** A tafsir: block tags become paragraph breaks, everything else is text. Returns a list of paragraphs. */
export function tafsirParagraphs(html, { maxParagraphs = 200, maxChars = 60000 } = {}) {
  if (typeof html !== 'string') return []
  const text = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>|<br\s*\/?>/gi, '\n\n')
  const plain = decodeEntities(stripTags(text)).slice(0, maxChars)
  return plain.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, maxParagraphs)
}

const CLASS_OK = /^[a-z][a-z0-9_-]{0,29}$/

/**
 * Tajweed text, e.g. `بِسْمِ <tajweed class=madda_normal>ٱ</tajweed>للَّهِ <span class=end>١</span>`.
 * Returns [{ t: 'text', c: 'madda_normal' | null }]. The verse-end marker is dropped (the reader draws its own).
 * Unknown tags are removed; a class that does not look like a plain name is ignored.
 */
export function parseTajweed(html) {
  if (typeof html !== 'string') return []
  const withoutEnd = html.replace(/<span\b[^>]*class\s*=\s*["']?end["']?[^>]*>[\s\S]*?<\/span>/gi, '')
  const out = []
  const push = (t, c) => { if (!t) return; const last = out[out.length - 1]; if (last && last.c === c) last.t += t; else out.push({ t, c }) }
  const re = /<tajweed\b([^>]*)>([\s\S]*?)<\/tajweed>/gi
  let i = 0, m
  while ((m = re.exec(withoutEnd))) {
    push(decodeEntities(stripTags(withoutEnd.slice(i, m.index))), null)
    const cls = /class\s*=\s*["']?([^\s"'>]+)/i.exec(m[1])?.[1]
    push(decodeEntities(stripTags(m[2])), cls && CLASS_OK.test(cls) ? cls : null)
    i = re.lastIndex
  }
  push(decodeEntities(stripTags(withoutEnd.slice(i))), null)
  return out.map((s) => ({ t: s.t.replace(/\s+/g, ' '), c: s.c })).filter((s) => s.t.trim() || s.t === ' ')
}
