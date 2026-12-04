const TONE = {
  idle: 'gray',
  searching: 'orange',
  connecting: 'orange',
  connected: 'green',
  disconnected: 'gray',
  error: 'red',
};

/** state: idle | searching | connecting | connected | disconnected | error */
export default function ConnectionStatus({ state, labels, className = '' }) {
  const busy = state === 'searching' || state === 'connecting' || state === 'error';
  return (
    <span className={`pill pill-status tone-${TONE[state]} ${className}`} role="status" aria-live="polite">
      {busy ? <span className="mini-spinner" /> : <i className={`dot dot-${TONE[state]}`} />}
      {labels[state]}
    </span>
  );
}
