'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Small self-view shown only while the other person's video is fullscreen.
 * Drag it anywhere on the screen (mouse or touch).
 */
export default function SelfPip({ streamRef, mirror, label }) {
  const box = useRef(null);
  const video = useRef(null);
  const drag = useRef(null);
  const [pos, setPos] = useState(null); // null = default corner (CSS)

  // Attach the camera stream whenever fullscreen starts.
  useEffect(() => {
    const sync = () => {
      const v = video.current;
      if (v && streamRef.current && v.srcObject !== streamRef.current) v.srcObject = streamRef.current;
    };
    document.addEventListener('fullscreenchange', sync);
    sync();
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [streamRef]);

  const clamp = (x, y) => {
    const el = box.current;
    const parent = el?.offsetParent;
    if (!el || !parent) return { x, y };
    return {
      x: Math.min(Math.max(0, x), parent.clientWidth - el.offsetWidth),
      y: Math.min(Math.max(0, y), parent.clientHeight - el.offsetHeight),
    };
  };

  // Keep it on screen after rotation / resize.
  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clamp(p.x, p.y) : p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onDown = (e) => {
    const el = box.current;
    el.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    const pr = el.offsetParent.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, pr };
    setPos({ x: r.left - pr.left, y: r.top - pr.top });
    e.stopPropagation();
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    setPos(clamp(e.clientX - d.pr.left - d.dx, e.clientY - d.pr.top - d.dy));
  };
  const onUp = () => { drag.current = null; };

  return (
    <div
      ref={box}
      className="pip"
      style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role="img"
      aria-label={label}
    >
      <video ref={video} autoPlay playsInline muted className={mirror ? 'mirror' : ''} />
    </div>
  );
}
