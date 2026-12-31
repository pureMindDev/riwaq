import { useState } from 'react'

// What the Muallim says after hearing a recitation. When the AI checker gives a verdict for every word, the learner sees their own
// passage coloured word by word (like a teacher marking a page): green right, red try again, grey not reached. Tapping a word gives
// one short, plain sentence. The long technical list is still there, but folded away.
const WORD_LABEL = { ok: 'right', wrong: 'needs another try', omitted: 'skipped', not_reached: 'not reached' }

function hintFor(w) {
  if (w.status === 'ok') return w.advice?.length ? 'The letters were right.' : 'This word was right.'
  if (w.status === 'omitted') return 'You skipped this word. Say it, then carry on.'
  if (w.status === 'not_reached') return 'You stopped before this word.'
  const kinds = new Set(w.problems?.map((p) => p.kind))
  if (kinds.size === 1 && kinds.has('vowel')) return 'A short vowel on this word did not sound right. Listen to the verse, then say it again.'
  if (kinds.size === 1 && kinds.has('extra')) return 'Something extra was heard in this word. Say it just as it is written.'
  if (kinds.size === 1 && kinds.has('missing')) return 'Part of this word was not said clearly. Say every letter.'
  return 'This word did not sound right. Listen to the verse, then say it again.'
}

const arabicNumber = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d])

export default function MuallimFeedback({ feedback, words }) {
  const f = feedback
  const [open, setOpen] = useState(null) // index of the word whose hint is showing
  const marked = f.verdict !== 'unclear' && words?.length > 0
  const right = marked ? words.filter((w) => w.status === 'ok').length : 0
  const toFix = marked ? words.filter((w) => w.status === 'wrong' || w.status === 'omitted') : []
  const advice = marked ? words.flatMap((w) => w.advice || []) : (f.advice || [])
  const title = f.verdict === 'passed' ? 'Correct, well done' : f.verdict === 'unclear' ? 'I could not hear you' : marked ? (right >= words.length / 2 ? 'Almost there' : 'Let’s try again') : 'The Muallim says'
  const shown = open !== null ? words?.[open] : null

  return (
    <section className={`muallim muallim-${f.verdict}`} aria-live="polite" aria-labelledby="muallim-h">
      <h3 id="muallim-h">{title}</h3>
      {marked ? (
        <p role="status"><strong>{f.verdict === 'passed' ? `All ${words.length} words right.` : `${right} of ${words.length} words right.`}</strong>{toFix.length > 0 && ` ${toFix.length === 1 ? 'One word needs' : `${toFix.length} words need`} another try.`}</p>
      ) : (
        <p role="status"><strong>{f.headline}</strong></p>
      )}

      {marked && (
        <>
          <p className="muallim-words" dir="rtl" lang="ar" data-testid="muallim-words">
            {words.map((w, i) => (
              <span key={i}>
                <button type="button" className={`mw mw-${w.status}${open === i ? ' mw-open' : ''}${w.advice?.length ? ' mw-tj' : ''}`} aria-pressed={open === i} aria-label={`${w.text}, ${WORD_LABEL[w.status]}`} onClick={() => setOpen(open === i ? null : i)}>{w.text}</button>
                {w.aya && words[i + 1]?.aya !== w.aya ? <span className="mw-end" aria-hidden="true"> ﴿{arabicNumber(w.aya)}﴾ </span> : ' '}
              </span>
            ))}
          </p>
          <p className="muted small-print mw-legend"><span className="mw-key mw-ok" /> Right <span className="mw-key mw-wrong" /> Try again <span className="mw-key mw-not_reached" /> Not reached. Tap a word to see why. A dot under a word means it has a Tajweed rule to watch.</p>
          {shown && (
            <p className={`mw-hint mw-hint-${shown.status}`} role="status" data-testid="mw-hint" dir="auto">
              <bdi lang="ar" className="mw-hint-word">{shown.text}</bdi> {hintFor(shown)}
              {shown.advice?.map((a, k) => <span key={k} className="mw-tip" data-testid="mw-tip"><strong>{a.rule ? `${a.rule}: ` : 'Tajweed: '}</strong>{a.message.replace(/^[^:]*:\s*/, '')}</span>)}
            </p>
          )}
          {toFix.length > 0 && f.verdict !== 'passed' && (
            <div className="mw-practise" data-testid="mw-practise">
              <strong>Practise these:</strong>
              <ul className="mw-chips" dir="rtl" lang="ar">
                {toFix.map((w) => <li key={w.index}><button type="button" className={`mw mw-${w.status}`} onClick={() => setOpen(w.index)}>{w.text}</button></li>)}
              </ul>
            </div>
          )}
        </>
      )}

      {!marked && f.corrections.length > 0 && (
        <ol className="corrections">
          {f.corrections.map((c, i) => <li key={`${c.word}-${c.type}-${i}`} dir="auto"><span className="correction-word">Word {c.word}</span> {c.message}</li>)}
        </ol>
      )}
      {marked && f.corrections.length > 0 && (
        <details className="mw-details">
          <summary>Show the technical details ({f.corrections.length})</summary>
          <ol className="corrections">
            {f.corrections.map((c, i) => <li key={`${c.word}-${c.type}-${i}`} dir="auto"><span className="correction-word">Word {c.word}</span> {c.message}</li>)}
          </ol>
        </details>
      )}
      {advice.length > 0 && (
        <details className="mw-details">
          <summary>Tajweed tips (these do not stop you passing)</summary>
          <ul className="corrections" data-testid="tajweed-advice">
            {[...new Map(advice.map((a) => [a.message, a])).values()].map((a, i) => <li key={i} dir="auto">{a.message}</li>)}
          </ul>
        </details>
      )}
      {f.verdict === 'try_again' && <p className="muted">Listen to the reference recitation, then recite the whole passage again.</p>}
    </section>
  )
}
