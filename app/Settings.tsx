// Which maps app opens directions, and which version of the app this is.
import type {SettingsActions} from './actions.ts';
export type SettingsProps = {mapsApp: string; version: string; actions: SettingsActions};
export function Settings({mapsApp, version, actions}: SettingsProps) {
  return <div id="settings">
    <h2>Settings</h2>
    <label htmlFor="app2">Directions open in
      <select id="app2" value={mapsApp} onChange={e => actions.useMapsApp(e.target.value)}><option value="apple">Apple Maps</option><option value="google">Google Maps</option><option value="waze">Waze</option></select>
    </label>
    <p id="version">Version {version}</p>
  </div>;
}
