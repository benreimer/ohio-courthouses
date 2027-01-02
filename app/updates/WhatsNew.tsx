// What changed in each of the last few versions, in a panel on top of the menu. Its ×, Escape or a
// tap outside it closes only the panel, and the menu is as it was.
import {Bar} from '../ui/Bar.tsx';
import {Box} from '../ui/Box.tsx';
import {CHANGES} from './changes.ts';
import {shortDate} from '../shared/dates.ts';
export function WhatsNew({version, onClose}: {version: string; onClose: () => void}) {
  return (
    <Box
      id="whatsnew"
      aria-labelledby="newstitle"
      onClose={onClose}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Bar title="What's new" titleId="newstitle" closeId="newsoff" onClose={onClose} />
      <div id="changes">
        {CHANGES.map(c => (
          <section key={c.version}>
            <h3>
              {c.version}{' '}
              <small>
                {shortDate(c.date)}
                {c.version === version && ' · this version'}
              </small>
            </h3>
            <ul>
              {c.notes.map(n => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Box>
  );
}
