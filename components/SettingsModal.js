'use client';
import { useEffect, useState } from 'react';
import Modal from './Modal';

function Segment({ value, onChange, options, label }) {
  return (
    <div className="segment" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button type="button" role="radio" aria-checked={value === v} key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

function Perm({ state, t }) {
  const map = {
    granted: ['ok', t.permGranted],
    denied: ['bad', t.permDenied],
    prompt: ['wait', t.permPrompt],
  };
  const [tone, text] = map[state] || ['wait', t.permUnknown];
  return <span className={`perm perm-${tone}`}><i className="dot" /> {text}</span>;
}

/** Edits a draft copy; nothing changes until "Save". */
export default function SettingsModal({ t, regions, provinces, initial, devices, permission, onSave, onClose, onPreview }) {
  const [d, setD] = useState(initial);
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  // Live preview; the page restores the saved theme if the dialog is cancelled.
  useEffect(() => { onPreview?.(d.theme, d.accent); }, [d.theme, d.accent]); // eslint-disable-line react-hooks/exhaustive-deps
  const ACCENTS = { orange: '#ff781f', purple: '#8b5cf6', blue: '#3b82f6', pink: '#ec4899' };

  return (
    <Modal title={t.settings} onClose={onClose} closeLabel={t.close}>
      <form className="settings-form" onSubmit={(e) => { e.preventDefault(); onSave(d); }}>
        <section className="settings-group">
          <h4>{t.settingsProfile}</h4>
          <div className="grid">
            <div className="field"><span id="s-gender">{t.myGender}</span>
              <Segment label={t.myGender} value={d.gender} onChange={(gender) => set({ gender })}
                options={[['male', t.male], ['female', t.female], ['unspecified', t.unspecified]]} />
            </div>
            <label className="field"><span>{t.myProvince}</span>
              <select value={d.province} onChange={(e) => set({ province: e.target.value })}>
                <option value="">{t.notSet}</option>
                {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          </div>
        </section>

        <section className="settings-group">
          <h4>{t.settingsMatch}</h4>
          <div className="grid">
            <label className="field"><span>{t.regionFilter}</span>
              <select value={d.filterRegion} onChange={(e) => set({ filterRegion: e.target.value })}>
                <option value="any">{t.anyRegion}</option>
                {Object.entries(regions).map(([k, r]) => <option key={k} value={k}>{r.emoji} {r.name}</option>)}
              </select>
            </label>
            <div className="field"><span>{t.lookingFor}</span>
              <Segment label={t.lookingFor} value={d.filterGender} onChange={(filterGender) => set({ filterGender })}
                options={[['any', t.any], ['male', t.male], ['female', t.female]]} />
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h4>{t.settingsTheme}</h4>
          <div className="field"><span>{t.themeMode}</span>
            <Segment label={t.themeMode} value={d.theme} onChange={(theme) => set({ theme })}
              options={[['light', t.themeLight], ['dark', t.themeDark], ['system', t.themeSystem]]} />
          </div>
          <div className="field"><span>{t.themeAccent}</span>
            <div className="swatches" role="radiogroup" aria-label={t.themeAccent}>
              {Object.entries(ACCENTS).map(([k, c]) => (
                <button type="button" key={k} role="radio" aria-checked={d.accent === k} aria-label={t.accents[k]} title={t.accents[k]}
                  className="swatch" style={{ '--c': c }} onClick={() => set({ accent: k })} />
              ))}
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h4>{t.settingsDevices}</h4>
          <div className="grid">
            <label className="field"><span>{t.camera} <Perm state={permission.cam} t={t} /></span>
              <select value={d.camId} onChange={(e) => set({ camId: e.target.value })}>
                {devices.cams.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
              </select>
            </label>
            <label className="field"><span>{t.mic} <Perm state={permission.mic} t={t} /></span>
              <select value={d.micId} onChange={(e) => set({ micId: e.target.value })}>
                {devices.mics.map((m, i) => <option key={m.deviceId} value={m.deviceId}>{m.label || `Mic ${i + 1}`}</option>)}
              </select>
            </label>
          </div>
          {(permission.cam === 'denied' || permission.mic === 'denied') && <p className="error">{t.permHelp}</p>}
        </section>

        <section className="settings-group">
          <h4>{t.settingsBehavior}</h4>
          <label className="check"><input type="checkbox" checked={d.mirror} onChange={(e) => set({ mirror: e.target.checked })} /><span>{t.mirror}</span></label>
          <label className="check"><input type="checkbox" checked={d.autoNext} onChange={(e) => set({ autoNext: e.target.checked })} /><span>{t.autoNext}</span></label>
        </section>

        <div className="modal-actions">
          <button type="button" className="btn btn-soft" onClick={onClose}>{t.cancel}</button>
          <button type="submit" className="btn btn-next">{t.save}</button>
        </div>
      </form>
    </Modal>
  );
}
