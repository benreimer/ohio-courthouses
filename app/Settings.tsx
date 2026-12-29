// Which maps app opens directions, which version of the app this is, and what changed in each one.
import {useEffect, useRef} from 'react';
import {CHANGES} from './changes.ts';
import {shortDate} from './dates.ts';
import {MapsMenu} from './MapsMenu.tsx';
import type {SettingsActions} from './actions.ts';
import type {MapsApp} from './types.ts';
export type SettingsProps = {mapsApp: MapsApp; version: string; actions: SettingsActions};
type News = {news: boolean; onNews: (open: boolean) => void};   // held by the menu, which closes it
export function Settings({mapsApp, version, actions, news, onNews}: SettingsProps & News) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (news) line.current?.scrollIntoView(); }, [news]);   // the list opens below the end of the menu
  return <div id="settings">
    <h2>Settings</h2>
    <label htmlFor="app2">Directions open in
      <MapsMenu id="app2" mapsApp={mapsApp} actions={actions}/>
    </label>
    <p id="version" ref={line}><button id="news" aria-expanded={news} aria-controls="changes" onClick={() => onNews(!news)}>Version {version}</button></p>
    <div id="changes" hidden={!news}>
      {news && CHANGES.map(c => <section key={c.version}><h3>{c.version} <small>{shortDate(c.date)}</small></h3><ul>{c.notes.map(n => <li key={n}>{n}</li>)}</ul></section>)}
    </div>
  </div>;
}
