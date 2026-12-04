const Icon = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

/** Covers the remote panel whenever there is no live remote video. */
export default function MatchingOverlay({ state, t, onStart, onCancel, media }) {
  if (state === 'connected') return null;
  const searching = state === 'searching';
  return (
    <div className={`matching state-${state}`}>
      <div className="matching-art" aria-hidden="true">
        {(searching || state === 'connecting' || state === 'error') && (
          <>
            <span className="ring r1" />
            <span className="ring r2" />
            <span className="ring r3" />
          </>
        )}
        <div className="matching-icon">
          {state === 'error' ? <Icon d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            : state === 'disconnected' ? <Icon d="M18.4 5.6 5.6 18.4M5 12a7 7 0 0 1 2-5m10 10a7 7 0 0 1-9.4 1" />
            : <svg width="46" height="46" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5v6a3.5 3.5 0 0 1-3.5 3.5H13l-3.6 3.3c-.6.5-1.4.1-1.4-.7V16h-.5A3.5 3.5 0 0 1 5 12.5z" /></svg>}
        </div>
      </div>

      {state === 'idle' && (
        <>
          <h2>{t.idleTitle}</h2>
          <p>{t.idleText}</p>
          <button className="btn btn-next btn-lg" onClick={onStart}>
            <Icon d="m5 4 10 8-10 8zM19 5v14" /> {t.start}
          </button>
          {media && (
            <ul className="media-status" aria-label={t.mediaStatus}>
              <li className={media.cam ? 'ok' : 'bad'}><i className="dot" /> {media.cam ? t.camReady : t.camOff}</li>
              <li className={media.mic ? 'ok' : 'bad'}><i className="dot" /> {media.mic ? t.micOnLabel : t.micOffLabel}</li>
              <li className="info">📍 {media.region}</li>
            </ul>
          )}
        </>
      )}
      {searching && (
        <>
          <h2>{t.searching}</h2>
          <p>{t.searchingSub}</p>
          <button className="btn btn-outline btn-sm" onClick={onCancel}>✕ {t.cancel}</button>
        </>
      )}
      {state === 'connecting' && (
        <>
          <h2>{t.conn.connecting}</h2>
          <p>{t.connectingSub}</p>
        </>
      )}
      {state === 'disconnected' && (
        <>
          <h2>{t.partnerLeft}</h2>
          <p>{t.disconnectedSub}</p>
          <button className="btn btn-next btn-lg" onClick={onStart}>{t.findNew}</button>
        </>
      )}
      {state === 'error' && (
        <>
          <h2>{t.conn.error}</h2>
          <p>{t.errorSub}</p>
        </>
      )}
    </div>
  );
}
