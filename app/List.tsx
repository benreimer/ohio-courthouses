// The search box, the three tabs and the list of counties.
// It keeps what was typed and which tab is on to itself. Everything else is handed to it.
import {memo, useState} from 'react';
import {listView, type Place, type Row, type Tab} from './listView.ts';
import type {CountyCode} from './ids.ts';

const TABS: [Tab, string][] = [['all', 'All'], ['todo', 'Not visited'], ['done', 'Visited']];
export type ListProps = {places: Place[]; within: number | null; trip: boolean; after: string; ready: boolean; onOpen: (id: CountyCode) => void};   // after: said below the last stop of a trip

export function List({places, within, trip, after, ready, onOpen}: ListProps) {
  const [tab, setTab] = useState<Tab>('all'), [text, setText] = useState('');
  const {rows, counts, empty} = listView(places, {tab, text, within, ready, trip});
  return <>
    <div className="find">
      <input id="q" type="search" placeholder="Search county or county seat" aria-label="Search county or county seat" autoComplete="off" hidden={within !== null || trip} value={text} onChange={e => setText(e.target.value)}/>
      <div className="tabs" id="tabs" role="group" aria-label="Show">
        {TABS.map(([id, label]) => <button key={id} id={'t-' + id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}{counts && <> <small>{counts[id]}</small></>}</button>)}
      </div>
    </div>
    <ul id="rows">{rows.map(r => <Line key={r.id} {...r} onOpen={onOpen}/>)}</ul>
    {after && tab === 'all' && <p id="tripback">{after}</p>}
    <p id="none" hidden={!empty}>{empty}</p>
  </>;
}

// memo: a row is drawn again only when something on it has changed
const Line = memo(function Line({id, name, detail, distance, note, look, stop, onOpen}: Row & Pick<ListProps, 'onOpen'>) {
  return <li><button data-f={id} className={look} onClick={() => onOpen(id)}>{stop && <span className="stop">{stop}</span>}<span><b>{name}</b><i>{detail}</i></span><span><em>{distance}</em><u>{note}</u></span></button></li>;
});
