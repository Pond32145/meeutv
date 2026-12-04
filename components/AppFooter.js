export default function AppFooter({ labels, onOpen, statusSlot }) {
  return (
    <footer className="app-footer">
      <nav>
        {['terms', 'privacy', 'help'].map((k, i) => (
          <span key={k}>
            {i > 0 && <span className="sep">|</span>}
            <button className="link-btn" onClick={() => onOpen(k)}>{labels[k]}</button>
          </span>
        ))}
      </nav>
      {statusSlot}
    </footer>
  );
}
