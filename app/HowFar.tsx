// How many miles away a courthouse may be: a slider, and a box to type it in.
import {useRef, useState, type ReactNode} from 'react';

export function HowFar({
  miles,
  most,
  slide,
  onMiles,
  children,
}: {
  miles: number;
  most: number;
  slide: number; // as far as the slider goes. Any distance up to the most can be typed
  onMiles: (miles: number) => void;
  children: ReactNode;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  function type(text: string) {
    setTyped(text);
    const n = Math.round(+text);
    if (n >= 1 && n <= most) onMiles(n);
  }
  function done() {
    if (typed && +typed > most) onMiles(most);
    setTyped(null);
  }
  return (
    <div className="reach">
      <label htmlFor="miles">Within</label>
      <input
        id="slide"
        type="range"
        min="5"
        max={slide}
        step="5"
        aria-label="Distance in miles"
        aria-valuetext={miles + ' miles'}
        value={miles}
        onChange={e => onMiles(+e.target.value)}
      />
      <input
        id="miles"
        ref={box}
        type="number"
        inputMode="numeric"
        min="1"
        max={most}
        value={typed ?? miles}
        onFocus={() => box.current!.select()}
        onChange={e => type(e.target.value)}
        onBlur={done}
        onKeyDown={e => {
          if (e.key === 'Enter') box.current!.blur();
        }}
      />
      <span>{children}</span>
    </div>
  );
}
