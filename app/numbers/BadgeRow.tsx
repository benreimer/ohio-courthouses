// One badge: its sign, what it is for, and when it was earned or how far it is. An earned one has a
// button that shares a picture of it.
import {useState} from 'react';
import {badgePicture} from './badgePicture.ts';
import {signOf} from './badgeSigns.ts';
import {badgeSays, NO_PICTURE, SHARE_AGAIN} from './numbersView.ts';
import {hand} from '../shared/share.ts';
import type {Badge} from './badges.ts';

function Sign({badge}: {badge: Badge}) {
  const sign = signOf(badge);
  return (
    <i aria-hidden="true">
      {'number' in sign ? (
        sign.number
      ) : (
        <svg viewBox="0 0 24 24">
          <path d={sign.line} />
        </svg>
      )}
    </i>
  );
}
// total: how many courthouses there are
export function BadgeRow({badge, total}: {badge: Badge; total: number}) {
  const {title, line} = badgeSays(badge);
  const [busy, setBusy] = useState(false);
  const [said, say] = useState('');
  async function share() {
    setBusy(true);
    try {
      const did = await hand(await badgePicture(badge, total), said === SHARE_AGAIN);
      say(did === 'tap again' ? SHARE_AGAIN : '');
    } catch {
      say(NO_PICTURE);
    }
    setBusy(false);
  }
  return (
    <li className={badge.on ? 'badge got' : 'badge'}>
      <Sign badge={badge} />
      <div>
        <b>{title}</b>
        <span>{line}</span>
        <span role="status">{said}</span>
      </div>
      {badge.on && (
        <button aria-label={`Share ${title}`} disabled={busy} onClick={share}>
          Share
        </button>
      )}
    </li>
  );
}
