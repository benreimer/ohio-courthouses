// Your numbers, the miles driven and the badges, in a panel over the page. The count at the top and
// the menu open it. It is about what is on the map, and only courthouses have badges.
import {useMemo} from 'react';
import {BadgeRow} from './BadgeRow.tsx';
import {Bar} from '../ui/Bar.tsx';
import {Box} from '../ui/Box.tsx';
import {badgesOf} from './badges.ts';
import {numbersOf} from './numbers.ts';
import {
  badgesInOrder,
  barsOf,
  groupedBy,
  NO_NUMBERS,
  ONLY_YOURS,
  tilesOf,
  type BarLine,
} from './numbersView.ts';
import {COURTHOUSES} from '../places/entries.ts';
import {entryOf, listed, listsOn} from '../places/lists.ts';
import {Miles} from './Miles.tsx';
import {onceEach} from '../places/places.ts';
import {usePlacesByList, useShared} from '../state/useShared.ts';
import type {MilesActions} from '../trips/tripActions.ts';

function Bars({title, lines}: {title: string; lines: BarLine[]}) {
  if (!lines.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul className="bars">
        {lines.map(({label, part, text}) => (
          <li key={label}>
            <span>{label}</span>
            <i>
              <u style={{width: `${part * 100}%`}} />
            </i>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
export type NumbersPanelProps = {actions: MilesActions; onClose: () => void};
export function NumbersPanel({actions, onClose}: NumbersPanelProps) {
  const sites = useShared('sites');
  const list = useShared('list');
  const off = useShared('off');
  const drives = useShared('drives');
  const trips = useShared('trips');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const byList = usePlacesByList();
  const places = useMemo(() => onceEach([...byList.values()].flat()), [byList]);
  const lists = listsOn({list, off});
  const grouped = groupedBy(lists);
  const hasBadges = lists.some(l => entryOf(l).badges);
  const numbers = useMemo(
    () => numbersOf({sites, list, off, trips, visits, drives}),
    [sites, list, off, trips, visits, drives],
  );
  const badges = useMemo(
    () => badgesInOrder(badgesOf({sites, trips, visits})),
    [sites, trips, visits],
  );
  const tiles = tilesOf(numbers);
  const {groups, years, miles} = barsOf(numbers);
  return (
    <Box
      id="numbers"
      aria-labelledby="numberstitle"
      onClose={onClose}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Bar title="Your numbers" titleId="numberstitle" closeId="numbersoff" onClose={onClose} />
      <div>
        {friends.size > 0 && <p id="onlyyours">{ONLY_YOURS}</p>}
        {tiles.length > 0 && (
          <dl id="tiles">
            {tiles.map(({label, value, small}) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <b>{value}</b>
                  <span>{small}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {!numbers.visited && <p id="nonumbers">{NO_NUMBERS}</p>}
        {grouped && <Bars title={grouped} lines={groups} />}
        <Bars title="By year" lines={years} />
        <Miles drives={drives} places={places} actions={actions} />
        <Bars title="Miles by year" lines={miles} />
        {hasBadges && (
          <section>
            <h3>Badges</h3>
            <ul id="badges">
              {badges.map(b => (
                <BadgeRow key={b.id} badge={b} total={listed(sites, COURTHOUSES).length} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </Box>
  );
}
