// Picks a friend's color. The name of the one that is picked is there too, for anyone who
// can't tell them apart.
import {COLORS} from './friends.ts';
import {COLOR_NAMES} from './friendsView.ts';
import type {Color} from '../shared/types.ts';
export function ColorPick({value, onPick}: {value: Color; onPick: (color: Color) => void}) {
  return (
    <fieldset className="colors">
      <legend>Color on the map: {COLOR_NAMES[value]}</legend>
      {COLORS.map(color => (
        <input
          key={color}
          type="radio"
          name="color"
          className={color}
          value={color}
          aria-label={COLOR_NAMES[color]}
          checked={color === value}
          onChange={() => onPick(color)}
        />
      ))}
    </fieldset>
  );
}
