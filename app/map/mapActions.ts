// What a tap on the map can lead to.
import type {PlaceId} from '../shared/ids.ts';
import type {Start} from '../shared/types.ts';
export type MapActions = {
  open(id: PlaceId): void;
  choose(among: PlaceId[]): void; // a tap could have meant any of these
  startAt(spot: Pick<Start, 'lat' | 'lng'>): void; // the tap that was waited for
  stopPicking(): void;
};
