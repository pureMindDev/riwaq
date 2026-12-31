import Sheet from '../Sheet.jsx'
import { ARABIC_SIZE, READER_THEMES, TRANS_SIZE, prefs } from '../../lib/prefs.js'
import { SCOPE_KINDS } from '../../lib/scopes.js'

const STYLES = [['flow', 'Flowing text'], ['mushaf', 'Printed page'], ['list', 'Verse by verse']]
const THEME_NAMES = { emerald: 'Emerald', sand: 'Sand', white: 'White', night: 'Night' }

// Reading settings, as a panel from the side: how much to read at once, how it looks, text size, page colour.
const TAJWEED_KEY = [['ghunnah', 'Ghunnah'], ['ikhfa', 'Ikhfā’'], ['idgham_ghunnah', 'Idghām with ghunnah'], ['idgham_wo_ghunnah', 'Idghām without ghunnah'], ['iqlab', 'Iqlāb'], ['qalqalah', 'Qalqalah'], ['madda_normal', 'Madd (2 counts)'], ['madda_permissible', 'Madd (2, 4 or 6)'], ['madda_necessary', 'Madd (6 counts)'], ['madda_obligatory', 'Madd (4 or 5)'], ['slnt', 'Silent letter']]

export default function SettingsSheet({ open, onClose, settings, scopes, onScope, extra, resources }) {
  const lists = resources?.status === 'success' ? resources : null
  return (
    <Sheet open={open} onClose={onClose} title="Reading settings" side="right" testid="settings-sheet">
      <fieldset className="st-group"><legend>View by</legend>
        <div className="st-radios">
          {SCOPE_KINDS.map((k) => (
            <label key={k.key} className={`st-radio${scopes.available(k.key) ? '' : ' off'}`}>
              <input type="radio" name="st-scope" checked={settings.scope === k.key} disabled={!scopes.available(k.key)} onChange={() => onScope(k.key)} />{k.label}
            </label>
          ))}
        </div>
        <p className="field-hint">The text continues as you scroll, to the end of the {SCOPE_KINDS.find((k) => k.key === settings.scope)?.label.toLowerCase()}.</p>
      </fieldset>

      <fieldset className="st-group"><legend>Style</legend>
        <div className="st-radios">
          {STYLES.map(([k, label]) => (
            <label key={k} className="st-radio"><input type="radio" name="st-style" checked={settings.phoneView === k} onChange={() => prefs.set({ phoneView: k })} />{label}</label>
          ))}
        </div>
      </fieldset>

      <fieldset className="st-group"><legend>Show</legend>
        <label className="check"><input type="checkbox" checked={settings.show.arabic} onChange={(e) => prefs.setShow({ arabic: e.target.checked })} />Arabic text</label>
        {!settings.show.arabic && <p className="field-hint">The Arabic is blurred so you can test your memory. Tap a verse to hear it or switch this back on to check.</p>}
        {extra}
        <label className="check"><input type="checkbox" checked={settings.show.tajweed} onChange={(e) => prefs.setShow({ tajweed: e.target.checked })} data-testid="st-tajweed" />Tajweed colours</label>
        {settings.show.tajweed && (
          <ul className="tj-key" aria-label="Tajweed colour key">{TAJWEED_KEY.map(([c, label]) => <li key={c}><span className={`tj tj-${c}`}>ــ</span> {label}</li>)}</ul>
        )}
        <label className="check"><input type="checkbox" checked={settings.show.translation} onChange={(e) => prefs.setShow({ translation: e.target.checked })} data-testid="st-translation" />Translation</label>
        {settings.show.translation && (
          lists ? (
            <select aria-label="Translation" value={settings.translationId || ''} onChange={(e) => prefs.set({ translationId: e.target.value ? Number(e.target.value) : null })} data-testid="st-translation-pick">
              <option value="">Choose a translation…</option>
              {lists.translations.map((t) => <option key={t.id} value={t.id}>{t.name}{t.language ? ` (${t.language})` : ''}</option>)}
            </select>
          ) : resources?.status === 'error' ? <p className="form-error" role="alert">{resources.error} <button type="button" className="btn btn-link" onClick={resources.retry}>Try again</button></p> : <p className="muted" role="status">Loading translations…</p>
        )}
        {settings.show.translation && !settings.translationId && lists && <p className="field-hint">Choose a translation to show it under each verse. The text switches to verse by verse so the translation sits under its verse.</p>}
        <label className="check"><input type="checkbox" checked={settings.show.tafsir} onChange={(e) => prefs.setShow({ tafsir: e.target.checked })} data-testid="st-tafsir" />Tafsir (tap a verse, then “Read tafsir”)</label>
        {settings.show.tafsir && (
          lists ? (
            <select aria-label="Tafsir" value={settings.tafsirId || ''} onChange={(e) => prefs.set({ tafsirId: e.target.value ? Number(e.target.value) : null })} data-testid="st-tafsir-pick">
              <option value="">Choose a tafsir…</option>
              {lists.tafsirs.map((t) => <option key={t.id} value={t.id}>{t.name}{t.language ? ` (${t.language})` : ''}</option>)}
            </select>
          ) : resources?.status === 'error' ? <p className="form-error" role="alert">{resources.error}</p> : <p className="muted" role="status">Loading tafsirs…</p>
        )}
      </fieldset>

      <fieldset className="st-group"><legend>Text size</legend>
        <label className="st-slide" htmlFor="st-ar">Arabic <output>{settings.arabicSize}</output></label>
        <input id="st-ar" type="range" min={ARABIC_SIZE.min} max={ARABIC_SIZE.max} step="1" value={settings.arabicSize} onChange={(e) => prefs.set({ arabicSize: Number(e.target.value) })} />
        <p className="st-sample fl-ar" lang="ar" dir="rtl" style={{ fontSize: `${settings.arabicSize}px` }}>بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>
        <label className="st-slide" htmlFor="st-tr">Translation and notes <output>{settings.transSize}</output></label>
        <input id="st-tr" type="range" min={TRANS_SIZE.min} max={TRANS_SIZE.max} step="1" value={settings.transSize} onChange={(e) => prefs.set({ transSize: Number(e.target.value) })} />
      </fieldset>

      <fieldset className="st-group"><legend>Page colour</legend>
        <div className="rd-themes" role="group" aria-label="Page colour">
          {READER_THEMES.map((t) => (
            <button key={t} type="button" className={`rd-theme rd-theme-${t}`} aria-pressed={settings.readerTheme === t} aria-label={THEME_NAMES[t]} title={THEME_NAMES[t]} onClick={() => prefs.set({ readerTheme: t })} />
          ))}
        </div>
      </fieldset>
    </Sheet>
  )
}
