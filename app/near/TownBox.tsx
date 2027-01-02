// A box to type a town in, with the ones that match below it. For near me and for both ends of a
// custom trip.
import {useRef, useState, type KeyboardEvent} from 'react';
import {findTowns} from '../places/distance.ts';
import type {Town} from '../shared/types.ts';

export function TownBox({
  id,
  label,
  hint,
  towns,
  onTown,
}: {
  id: string; // of the box. What it finds has the same one with more behind it
  label: string;
  hint: string; // while it is empty
  towns: readonly Town[];
  onTown: (town: Town) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null); // at: the town that Enter would choose
  const found: readonly Town[] | null = open && typed !== null ? findTowns(towns, typed) : null;
  const hits = found ?? [];
  const choose = (town: Town | undefined) => {
    if (!town) return;
    box.current!.blur();
    onTown(town);
  };
  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? hits.length - 1 : 0;
    if (e.key === 'Enter') {
      e.preventDefault();
      choose(hits[at]);
    } else if (step && hits.length) {
      e.preventDefault();
      setAt((at + step) % hits.length);
    } else if (e.key === 'Escape' && found) {
      e.preventDefault();
      setOpen(false);
    }
  }
  return (
    <>
      <input
        id={id}
        className="townbox"
        ref={box}
        type="text"
        placeholder={hint}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="done"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={!!found}
        aria-controls={id + 'hits'}
        aria-describedby={id + 'hint'}
        aria-activedescendant={hits.length ? id + 'hit' + at : undefined}
        value={typed ?? label}
        onFocus={() => box.current!.select()}
        onChange={e => {
          setTyped(e.target.value);
          setOpen(true);
          setAt(0);
        }}
        onBlur={() => {
          setTyped(null);
          setOpen(false);
        }}
        onKeyDown={key}
      />
      <ul
        id={id + 'hits'}
        className="hits"
        role="listbox"
        aria-label="Towns"
        hidden={!found}
        onMouseDown={e => e.preventDefault()}
      >
        {/* so the keyboard stays until a town is chosen */}
        {hits.map((t, i) => (
          <li
            key={i}
            id={id + 'hit' + i}
            role="option"
            aria-selected={i === at}
            onClick={() => choose(t)}
          >
            {t[0]}
          </li>
        ))}
        {found && !hits.length && (
          <li className="no">
            No town by that name here. Try a bigger one nearby, or use the map.
          </li>
        )}
      </ul>
    </>
  );
}
