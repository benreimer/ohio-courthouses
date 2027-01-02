// The search box, the three tabs and the list of places.
// What was typed and which tab is on are kept by whoever draws it, so they can outlast it.
import {memo} from 'react';
import {listView, type ListLook, type Row} from './listView.ts';
import {wordsOf} from '../places/listsView.ts';
import type {Search, Tab} from '../places/search.ts';
import type {PlaceId} from '../shared/ids.ts';
import type {Place} from '../places/places.ts';

const TABS: [Tab, string][] = [
  ['all', 'All'],
  ['todo', 'Not visited'],
  ['done', 'Visited'],
];
export type ListProps = {
  places: Place[];
  search: Search;
  ready: boolean;
  look: ListLook;
  onLook: (look: ListLook) => void;
  onOpen: (id: PlaceId) => void;
};

export function List({places, search, ready, look, onLook, onOpen}: ListProps) {
  const {tab, text} = look;
  const words = wordsOf(places);
  const {rows, counts, empty} = listView(places, search, {tab, text, ready});
  return (
    <>
      <div className="find">
        <input
          id="q"
          type="search"
          placeholder={words.search}
          aria-label={words.search}
          autoComplete="off"
          hidden={!search.byName}
          value={text}
          onChange={e => onLook({tab, text: e.target.value})}
        />
        <div className="tabs" id="tabs" role="group" aria-label="Show">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              id={'t-' + id}
              aria-pressed={tab === id}
              onClick={() => onLook({tab: id, text})}
            >
              {label}
              {counts && (
                <>
                  {' '}
                  <small>{counts[id]}</small>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <ul id="rows">
        {rows.map(r => (
          <Line key={r.id} {...r} onOpen={onOpen} />
        ))}
      </ul>
      {search.after && tab === 'all' && <p id="tripback">{search.after}</p>}
      <p id="none" hidden={!empty}>
        {empty}
      </p>
    </>
  );
}

// memo: a row is drawn again only when something on it has changed
const Line = memo(function Line({
  id,
  name,
  detail,
  label,
  note,
  look,
  number,
  onOpen,
}: Row & Pick<ListProps, 'onOpen'>) {
  return (
    <li>
      <button data-f={id} className={look} onClick={() => onOpen(id)}>
        {number && <span className="stop">{number}</span>}
        <span>
          <b>{name}</b>
          <i>{detail}</i>
        </span>
        <span>
          <em>{label}</em>
          <u>{note}</u>
        </span>
      </button>
    </li>
  );
});
