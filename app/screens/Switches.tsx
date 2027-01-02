// In Everything, a switch for each list above the map: the mark its places have there, its name and
// how many of them have been visited.
import {ShapeOf} from '../map/PlaceLayer.tsx';
import {SWITCHES, type SwitchLine} from '../places/listsView.ts';
import type {ListActions} from './actions.ts';

// a county that fills in has a square
const Sign = ({look}: Pick<SwitchLine, 'look'>) => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    {look === 'area' ? (
      <rect x="2" y="2" width="16" height="16" rx="2" />
    ) : (
      <ShapeOf shape={look} spot={[10, 10]} r={8} />
    )}
  </svg>
);
type SwitchesProps = {lines: readonly SwitchLine[]; onSwitch: ListActions['flip']};
export const Switches = ({lines, onSwitch}: SwitchesProps) => (
  <ul id="switches" aria-label={SWITCHES}>
    {lines.map(({list, look, name, count, on}) => (
      <li key={list}>
        <button id={`on-${list}`} aria-pressed={on} onClick={() => onSwitch(list)}>
          <Sign look={look} />
          <span>
            {name} <small>{count}</small>
          </span>
        </button>
      </li>
    ))}
  </ul>
);
