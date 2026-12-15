import { useEffect, useRef } from 'react';

const fmt = (ts) => new Date(ts).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

/** Collapses to a one-line hint while empty; grows into a scrollable message list. */
export default function ChatPanel({ messages, typing, t, onRetry }) {
  const scroller = useRef(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, typing]);
  const empty = messages.length === 0 && !typing;
  // on phones the panel floats over the video; tapping it brings up the message box
  const focusInput = () => document.querySelector('.chat-input input:not(:disabled)')?.focus();

  return (
    <aside className={`chat-panel ${empty ? 'empty' : ''}`} aria-label={t.chatPanel} onClick={focusInput}>
      {empty ? (
        <p className="chat-empty">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
          {t.chatEmpty}
        </p>
      ) : (
        <div className="messages" ref={scroller} role="log" aria-live="polite">
          {messages.map((m) => {
            if (m.from === 'sys') return <div key={m.id} className="msg sys">{m.text}</div>;
            const failed = m.state === 'failed';
            return (
              <div key={m.id} className={`msg-row ${m.from}`}>
                <div className={`msg ${m.from} ${m.state === 'sending' ? 'is-sending' : ''} ${failed ? 'is-failed' : ''}`}>{m.text}</div>
                <div className="msg-meta">
                  {failed ? (
                    <button className="retry" onClick={() => onRetry(m)}>⚠ {t.sendFailed}</button>
                  ) : (
                    <>
                      {m.state === 'sending' ? t.sending : fmt(m.ts)}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {typing && <div className="msg sys typing" aria-label={t.typing}><span /><span /><span /></div>}
        </div>
      )}
    </aside>
  );
}
