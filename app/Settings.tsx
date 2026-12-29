// Which maps app opens directions, which version of the app this is, and what changed in each one.
import {useEffect, useRef} from 'react';
import {CHANGES} from './changes.ts';
import {shortDate} from './dates.ts';
import type {SettingsActions} from './actions.ts';
export type SettingsProps = {mapsApp: string; version: string; actions: SettingsActions};
type News = {news: boolean; onNews: (open: boolean) => void};   // held by the menu, which closes it
export function Settings({mapsApp, version, actions, news, onNews}: SettingsProps & News) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (news) line.current?.scrollIntoView(); }, [news]);   // the list opens below the end of the menu
  return <div id="settings">
    <h2>Settings</h2>
    <label htmlFor="app2">Directions open in
      <select id="app2" value={mapsApp} onChange={e => actions.useMapsApp(e.target.value)}><option value="apple">Apple Maps</option><option value="google">Google Maps</option><option value="waze">Waze</option></select>
    </label>
    <p id="version" ref={line}><button id="news" aria-expanded={news} aria-controls="changes" onClick={() => onNews(!news)}>Version {version}</button></p>
    <div id="changes" hidden={!news}>
      {news && CHANGES.map(c => <section key={c.version}><h3>{c.version} <small>{shortDate(c.date)}</small></h3><ul>{c.notes.map(n => <li key={n}>{n}</li>)}</ul></section>)}
    </div>
  </div>;
}
