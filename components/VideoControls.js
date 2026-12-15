import { ThaiFlag } from './Brand';

const Chevron = () => (
  <svg className="select-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
);

export function NextButton({ onClick, label, disabled }) {
  return (
    <button className="btn btn-next" onClick={onClick} disabled={disabled} aria-label={label}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 5.5v13a1 1 0 0 0 1.6.8l8-6.5a1 1 0 0 0 0-1.6l-8-6.5A1 1 0 0 0 4 5.5zm9 0v13a1 1 0 0 0 1.6.8l8-6.5a1 1 0 0 0 0-1.6l-8-6.5A1 1 0 0 0 13 5.5z" /></svg>
      <span className="btn-label">{label}</span>
    </button>
  );
}

export function StopButton({ onClick, label, disabled }) {
  return (
    <button className="btn btn-stop" onClick={onClick} disabled={disabled} aria-label={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" /></svg>
      <span className="btn-label">{label}</span>
    </button>
  );
}

function Selector({ icon, label, value, onChange, children }) {
  return (
    <label className="select">
      <span className="select-icon" aria-hidden="true">{icon}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <Chevron />
    </label>
  );
}

/** "Country" selector of the original — here it filters by Thai region. */
export function CountrySelector({ value, onChange, regions, label, anyLabel }) {
  return (
    <Selector icon={<ThaiFlag />} label={label} value={value} onChange={onChange}>
      <option value="any">{anyLabel}</option>
      {Object.entries(regions).map(([k, r]) => (
        <option key={k} value={k}>{r.emoji} {r.name}</option>
      ))}
    </Selector>
  );
}

export function GenderSelector({ value, onChange, label, options }) {
  return (
    <Selector icon="⚥" label={label} value={value} onChange={onChange}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </Selector>
  );
}

export function ChatInput({ value, onChange, onSend, disabled, placeholder, sendLabel }) {
  return (
    <form className="chat-input" onSubmit={onSend}>
      <input
        value={value}
        maxLength={500}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
      />
      <button className="send-btn" disabled={disabled || !value.trim()} aria-label={sendLabel} title={sendLabel}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 22 12 3.4 3.6 3.4 10l12 2-12 2z" /></svg>
      </button>
    </form>
  );
}

/** Next / Stop / Region / Gender / Chat input bar */
export default function VideoControls({ children }) {
  return <div className="controls-bar">{children}</div>;
}
