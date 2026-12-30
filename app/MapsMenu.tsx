// Which maps app opens directions. The card and Settings both show it.
import {MAPS_APPS} from './directions.ts';
import type {SettingsActions} from './actions.ts';
import type {MapsApp} from './types.ts';
export const MapsMenu = ({
  id,
  mapsApp,
  actions,
}: {
  id: string;
  mapsApp: MapsApp;
  actions: SettingsActions;
}) => (
  <select id={id} value={mapsApp} onChange={e => actions.useMapsApp(e.target.value)}>
    {MAPS_APPS.map(a => (
      <option key={a.id} value={a.id}>
        {a.name}
      </option>
    ))}
  </select>
);
