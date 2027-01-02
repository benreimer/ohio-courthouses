// Finding where the phone is, for whichever panel asks: near me, a trip that starts at the closest
// stop, or an end of a custom one.
// It looks once at a time, however often the button is tapped. If something else was chosen in the
// meantime, that stays and the answer is ignored.
import {useEffect, useRef, useState} from 'react';
import {whereAmI, type NoSpot, type Spot} from './location.ts';
import type {Spotted} from '../shared/types.ts';

type Asker<T> = {
  chosen: T; // what is chosen now, as it was last drawn
  now: () => T; // the same, as it is this very moment
  same: (a: T, b: T) => boolean; // whether nothing else has been chosen since
  found: (spot: Spot, from: T) => void; // from: what was chosen when the looking began
  heard: (spot: Spotted | null) => void; // the same, also when nobody waits for it any more
};
export function useLocate<T>({chosen, now, same, found, heard}: Asker<T>) {
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState<{why: NoSpot; from: T} | null>(null);
  const busy = useRef(false);
  const open = useRef(true);
  // a panel that has closed doesn't want the answer any more
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  async function locate(quiet = false) {
    // quiet: don't show a problem, because nobody tapped anything
    if (busy.current) return;
    const from = now();
    busy.current = true;
    setFinding(true);
    setProblem(null);
    const answer = await whereAmI();
    if (typeof answer !== 'string') heard(answer);
    else if (answer === 'far') heard(null);
    if (open.current && same(from, now())) {
      if (typeof answer !== 'string') found(answer, from);
      else if (!quiet) setProblem({why: answer, from});
    }
    busy.current = false;
    setFinding(false);
  }
  // it is over once something else is chosen, and doesn't come back with the old choice
  if (problem && !same(problem.from, chosen)) setProblem(null);
  return {finding, locate, why: problem?.why ?? null, forget: () => setProblem(null)};
}
