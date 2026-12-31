// The row at the top of whatever covers the page, and of a trip screen: what it is, and the × that
// closes it. It stays there while the rest scrolls, so the × is always in reach and never covers a
// button. onBack: there is a screen to go back to, and an arrow that does.
export function Bar({
  title,
  titleId,
  closeId,
  onClose,
  onBack,
}: {
  title: string;
  titleId?: string;
  closeId: string;
  onClose: () => void;
  onBack?: (() => void) | undefined;
}) {
  return (
    <header className="bar">
      {onBack && (
        <button id="goback" aria-label="Back" onClick={onBack}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12.5 4l-6 6 6 6" />
          </svg>
        </button>
      )}
      <h2 id={titleId}>{title}</h2>
      <button id={closeId} aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
    </header>
  );
}
