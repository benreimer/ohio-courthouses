// The row at the top of whatever covers the page: what it is, and the × that closes it. It stays
// there while the rest scrolls, so the × is always in reach and never covers a button.
export function Bar({
  title,
  titleId,
  closeId,
  onClose,
}: {
  title: string;
  titleId?: string;
  closeId: string;
  onClose: () => void;
}) {
  return (
    <header className="bar">
      <h2 id={titleId}>{title}</h2>
      <button id={closeId} aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
    </header>
  );
}
