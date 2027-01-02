// Asks for a name: a friend's, or a saved trip's. It stays open, and
// says why, until the name is fine.
import {useRef, useState, type FormEvent, type ReactNode} from 'react';
import {NAME_LENGTH, tidyName} from '../shared/names.ts';
type NameFormProps = {
  id: string; // goes in front of the ids inside: palname, ownname
  ask: string;
  hint: string;
  go: string;
  placeholder: string;
  first?: string; // a name to start from
  replace?: boolean; // the first name is only a suggestion, so typing takes its place
  onName: (name: string) => Promise<string>; // '' when the name is fine, or else why it isn't
  onCancel: () => void;
  children?: ReactNode; // anything else it asks for
};
export function NameForm({
  id,
  ask,
  hint,
  go,
  placeholder,
  first = '',
  replace = false,
  onName,
  onCancel,
  children,
}: NameFormProps) {
  const [name, setName] = useState(first);
  const [wrong, setWrong] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const n = tidyName(name);
    if (!n) return box.current?.focus(); // busy: a second tap before the first has been answered
    busy.current = true;
    try {
      setWrong(await onName(n));
    } finally {
      busy.current = false;
    }
  }
  return (
    <form className="naming" id={id + 'form'} onSubmit={submit}>
      <label htmlFor={id + 'name'} id={id + 'ask'}>
        {ask}
      </label>
      <input
        id={id + 'name'}
        ref={box}
        type="text"
        maxLength={NAME_LENGTH}
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="done"
        placeholder={placeholder}
        aria-describedby={id + 'hint'}
        autoFocus
        value={name}
        onFocus={e => {
          if (replace) e.target.select();
        }}
        onChange={e => setName(e.target.value)}
      />
      <p id={id + 'hint'} role="status">
        {wrong || hint}
      </p>
      {children}
      <div>
        <button id={id + 'ok'}>{go}</button>
        <button type="button" id={id + 'no'} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
