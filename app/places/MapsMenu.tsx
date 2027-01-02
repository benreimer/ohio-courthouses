// Which maps app opens directions. The card and Settings both show it.
import {MAPS_APPS} from './directions.ts';
import type {MapsApp} from '../shared/types.ts';

export type MapsActions = {useMapsApp(app: string): void};
export const MapsMenu = ({
  id,
  mapsApp,
  actions,
}: {
  id: string;
  mapsApp: MapsApp;
  actions: MapsActions;
}) => (
  <select id={id} value={mapsApp} onChange={e => actions.useMapsApp(e.target.value)}>
    {MAPS_APPS.map(a => (
      <option key={a.id} value={a.id}>
        {a.name}
      </option>
    ))}
  </select>
);
