// How the map shows who has been somewhere: white for you, a color for a friend, stripes for the
// two of you, and gray for several friends. The layers of the map and the key at the top only say
// who has been, and index.html has the styles that these words name.
import type {Color} from '../shared/types.ts';

// friends: the color of the one who has been, or several
export type Who = {you: boolean; friends: Color | 'several' | ''};
export const lookOf = ({you, friends}: Who) =>
  friends ? `${you ? 'both' : 'pal'} ${friends}` : you ? 'lit' : '';
// what a place you share is filled with
export const stripesOf = ({you, friends}: Who) => (you ? friends : '');
