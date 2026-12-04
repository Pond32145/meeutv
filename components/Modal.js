'use client';
import { useEffect, useRef } from 'react';

export default function Modal({ title, children, onClose, closeLabel }) {
  const box = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Runs once per open: move focus into the dialog, restore it on close.
  useEffect(() => {
    const previous = document.activeElement;
    box.current?.focus();
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn btn-soft btn-sm" onClick={onClose}>✕ {closeLabel}</button>
        </div>
        {children}
      </div>
    </div>
  );
}
