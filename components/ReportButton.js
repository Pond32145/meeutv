export default function ReportButton({ onClick, label }) {
  return (
    <button className="chip-btn chip-report" onClick={onClick} title={label}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 22V4m0 0h13l-2 4 2 4H4" /></svg>
      <span>{label}</span>
    </button>
  );
}
