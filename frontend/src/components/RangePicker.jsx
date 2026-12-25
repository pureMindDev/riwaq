import { useEffect, useState } from 'react'

// "Read from here to here": choose a start and an end verse (any surah, any page).
export default function RangePicker({ index, order, range, selected, onApply, onClear }) {
  const parse = (k) => order.parse(k) || { surah: 1, verse: 1 }
  const init = () => { const a = parse(range?.from || selected), b = parse(range?.to || range?.from || selected); return { fs: a.surah, fv: a.verse, ts: b.surah, tv: b.verse } }
  const [f, setF] = useState(init)
  useEffect(() => { if (range?.from && range?.to) setF(init()) }, [range?.from, range?.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = (id) => index.surahs[id - 1].versesCount
  const opts = (id) => Array.from({ length: count(id) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)
  const surahOpts = index.surahs.map((x) => <option key={x.id} value={x.id}>{x.id}. {x.nameSimple}</option>)
  const from = `${f.fs}:${f.fv}`, to = `${f.ts}:${f.tv}`
  const backwards = order.compare(from, to) > 0
  const setSurah = (side, id) => setF((c) => ({ ...c, [side === 'f' ? 'fs' : 'ts']: id, [side === 'f' ? 'fv' : 'tv']: 1 }))
  return (
    <div className="rd-rangepick" data-testid="range-picker">
      <div className="rd-rp-row">
        <span className="rd-rp-lab">From</span>
        <select aria-label="From surah" value={f.fs} onChange={(e) => setSurah('f', Number(e.target.value))}>{surahOpts}</select>
        <select aria-label="From ayah" value={f.fv} onChange={(e) => setF({ ...f, fv: Number(e.target.value) })}>{opts(f.fs)}</select>
      </div>
      <div className="rd-rp-row">
        <span className="rd-rp-lab">To</span>
        <select aria-label="To surah" value={f.ts} onChange={(e) => setSurah('t', Number(e.target.value))}>{surahOpts}</select>
        <select aria-label="To ayah" value={f.tv} onChange={(e) => setF({ ...f, tv: Number(e.target.value) })}>{opts(f.ts)}</select>
      </div>
      {backwards && <p className="muted small-print" role="alert">The end must come after the start.</p>}
      <div className="rd-rp-actions">
        <button type="button" className="btn btn-primary" disabled={backwards} onClick={() => onApply(from, to)}>Read this range</button>
        {range && <button type="button" className="link-btn" onClick={onClear}>Clear</button>}
      </div>
      {range?.from && range?.to && <p className="rd-range-on" data-testid="range-status">Reading {range.from} &rarr; {range.to}, then back to the start. Press play.</p>}
    </div>
  )
}
