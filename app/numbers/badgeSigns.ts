// What is drawn on a badge: its number, or a sign, which is a line in a square of 24. The screen
// and the picture to share draw the same one.
import type {Badge, BadgeKind} from './badges.ts';
const COLUMNS = 'M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18';
const SIGNS: Partial<Record<BadgeKind, string>> = {
  region:
    'M12 21s-7-6.2-7-11.2a7 7 0 0 1 14 0c0 5-7 11.2-7 11.2zM12 7.3a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z',
  day: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  edges: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7l2.5 5-2.5 5-2.5-5z',
  old: COLUMNS,
  new: 'M6 20V4.5h12V20M3 20h18M10 8.5h4M10 12h4M12 20v-4',
  photos: 'M3.5 8h4L9 5.5h6L16.5 8h4v11h-17zM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z',
};
export const signOf = ({kind, of}: Badge): {number: string} | {line: string} => {
  const line = SIGNS[kind];
  return line ? {line} : {number: String(of)};
};
