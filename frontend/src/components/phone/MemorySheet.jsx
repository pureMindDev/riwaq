import Sheet from '../Sheet.jsx'

const MAX_VERSES = 15

// "Test me": choose how many verses of one Surah to recite from memory. The text of those verses is hidden while you recite.
export default function MemorySheet({ open, onClose, draft, onDraft, surah, onStart }) {
  if (!draft || !surah) return null
  const count = surah.versesCount
  const verses = Array.from({ length: count }, (_, i) => i + 1)
  const toOptions = verses.filter((v) => v >= draft.from && v < draft.from + MAX_VERSES)
  return (
    <Sheet open={open} onClose={onClose} title="Recite from memory" testid="memory-sheet"
      footer={<button type="button" className="btn btn-primary" style={{ width: '100%', minHeight: 48 }} onClick={onStart} data-testid="memory-start">Hide the text and start</button>}>
      <p>{surah.nameSimple}: choose the verses you want to recite without looking. They are hidden while you recite, then your words are marked.</p>
      <fieldset className="as-pick"><legend>Verses</legend>
        <label>From verse
          <select value={draft.from} onChange={(e) => { const f = Number(e.target.value); onDraft({ from: f, to: Math.min(Math.max(draft.to, f), f + MAX_VERSES - 1, count) }) }} data-testid="memory-from">
            {verses.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        <label>To verse
          <select value={draft.to} onChange={(e) => onDraft({ ...draft, to: Number(e.target.value) })} data-testid="memory-to">
            {toOptions.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
      </fieldset>
      <p className="muted small-print">Up to {MAX_VERSES} verses at a time. This is practice: it never changes your Hifz or Muraja'ah progress. Verses with a mistake are added to your Review list.</p>
    </Sheet>
  )
}
