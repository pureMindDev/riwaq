import Sheet from '../Sheet.jsx'
import { ARABIC_SIZE, READER_THEMES, TRANS_SIZE, prefs } from '../../lib/prefs.js'
import { SCOPE_KINDS } from '../../lib/scopes.js'

const STYLES = [['flow', 'Flowing text'], ['mushaf', 'Printed page'], ['list', 'Verse by verse']]
const THEME_NAMES = { emerald: 'Emerald', sand: 'Sand', white: 'White', night: 'Night' }

// Reading settings, as a panel from the side: how much to read at once, how it looks, text size, page colour.
export default function SettingsSheet({ open, onClose, settings, scopes, onScope, extra }) {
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
        {!settings.show.arabic && <p className="field-hint">The Arabic is hidden. Tap a verse number area to peek, or switch this back on.</p>}
        {extra}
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
