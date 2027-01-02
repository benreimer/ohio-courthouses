// Asks which place a tap on the map was for, when several are close together.
import {Box} from '../ui/Box.tsx';
import {WHICH_ONE} from '../places/listsView.ts';
import type {PlaceId} from '../shared/ids.ts';
import type {Place} from '../places/places.ts';

export type WhichPlaceProps = {
  places: readonly Place[];
  onPick: (id: PlaceId) => void;
  onClose: () => void;
};
export function WhichPlace({places, onPick, onClose}: WhichPlaceProps) {
  return (
    <Box
      id="which"
      aria-labelledby="whichtitle"
      onClose={onClose}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div>
        <h2 id="whichtitle">{WHICH_ONE}</h2>
        <ul>
          {places.map(({id, name, town}) => (
            <li key={id}>
              <button onClick={() => onPick(id)}>
                <b>{name}</b>
                <span>{town}</span>
              </button>
            </li>
          ))}
        </ul>
        <button id="whichno" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Box>
  );
}
