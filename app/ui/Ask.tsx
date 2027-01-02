// Asks before something is deleted, in a box in the middle of the screen. Escape,
// or a tap outside it, means no.
import {useEffect, useRef} from 'react';
import {Box} from './Box.tsx';
import type {Question} from './askView.ts';
export function Ask({
  question: {title, about, detail, yes, no},
  onYes,
  onNo,
}: {
  question: Question;
  onYes: () => void;
  onNo: () => void;
}) {
  const opened = useRef(Infinity);
  useEffect(() => {
    opened.current = performance.now();
  }, []);
  // the second half of a double tap is no answer
  const sure = () => {
    if (performance.now() - opened.current > 400) onYes();
  };
  return (
    <Box
      id="ask"
      aria-labelledby="asktitle"
      aria-describedby="askwhat"
      onClose={onNo}
      onClick={e => {
        if (e.target === e.currentTarget) onNo();
      }}
    >
      <div>
        <h2 id="asktitle">{title}</h2>
        <div id="askwhat">
          <p>{about}</p>
          <p>{detail}</p>
        </div>
        <button id="yes" onClick={sure}>
          {yes}
        </button>
        <button id="no" onClick={onNo}>
          {no}
        </button>
      </div>
    </Box>
  );
}
