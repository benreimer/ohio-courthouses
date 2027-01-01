// Your numbers and badges, in a panel over the page. The count at the top and the menu open it.
import {useMemo} from 'react';
import {BadgeRow} from './BadgeRow.tsx';
import {Bar} from './Bar.tsx';
import {Box} from './Box.tsx';
import {badgesOf} from './badges.ts';
import {numbersOf} from './numbers.ts';
import {
  badgesInOrder,
  barsOf,
  NO_NUMBERS,
  ONLY_YOURS,
  tilesOf,
  type BarLine,
} from './numbersView.ts';
import {useShared} from './useShared.ts';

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
export function NumbersPanel({onClose}: {onClose: () => void}) {
  const sites = useShared('sites');
  const trips = useShared('trips');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const numbers = useMemo(() => numbersOf({sites, trips, visits}), [sites, trips, visits]);
  const badges = useMemo(
    () => badgesInOrder(badgesOf({sites, trips, visits})),
    [sites, trips, visits],
  );
  const tiles = tilesOf(numbers);
  const {regions, years} = barsOf(numbers);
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
        {tiles.length ? (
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
        ) : (
          <p id="nonumbers">{NO_NUMBERS}</p>
        )}
        <Bars title="By region" lines={regions} />
        <Bars title="By year" lines={years} />
        <section>
          <h3>Badges</h3>
          <ul id="badges">
            {badges.map(b => (
              <BadgeRow key={b.id} badge={b} total={numbers.total} />
            ))}
          </ul>
        </section>
      </div>
    </Box>
  );
}
