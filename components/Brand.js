export function Logo({ size = 'md' }) {
  return (
    <div className={`logo logo-${size}`}>
      <svg className="logo-mark" viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id="mt-bg" x1="6" y1="2" x2="42" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0" style={{ stopColor: 'var(--brand)' }} />
            <stop offset="1" style={{ stopColor: 'var(--brand-ink)' }} />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="14" fill="url(#mt-bg)" />
        {/* two video tiles meeting: the back one is a partner, the front one is you */}
        <rect x="9" y="9" width="21" height="21" rx="6" fill="#fff" fillOpacity=".5" />
        <rect x="18" y="18" width="21" height="21" rx="6" fill="#fff" />
        <path d="M26.5 24.2v6.6c0 .8.9 1.3 1.5.9l5.2-3.3c.6-.4.6-1.3 0-1.7L28 23.3c-.6-.4-1.5.1-1.5.9z" fill="url(#mt-bg)" />
      </svg>
      <span className="logo-text">meeu<b>tv</b></span>
    </div>
  );
}

export function ThaiFlag({ className = '' }) {
  return (
    <svg className={`flag ${className}`} viewBox="0 0 30 20" aria-label="ธงชาติไทย">
      <rect width="30" height="20" fill="#a51931" />
      <rect y="3.33" width="30" height="13.34" fill="#f4f5f8" />
      <rect y="6.67" width="30" height="6.66" fill="#2d2a4a" />
    </svg>
  );
}
