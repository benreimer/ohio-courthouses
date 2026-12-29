// A box in the middle of the screen that asks before something is deleted. Nothing behind it can be used until it is answered.
// Escape, or a tap outside it, means no.
import {useLayoutEffect, useRef, type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import type {Question} from './askView.ts';
export function Ask({question: {title, about, detail, yes, no}, onYes, onNo}: {question: Question; onYes: () => void; onNo: () => void}) {
  const box = useRef<HTMLDialogElement>(null), opened = useRef(0);
  useLayoutEffect(() => {
    const el = box.current!; el.showModal(); el.focus(); opened.current = performance.now();   // the box has the focus, not a button, so a key pressed by accident is no answer
    return () => el.close();   // the focus goes back to where it was
  }, []);
  const sure = () => { if (performance.now() - opened.current > 400) onYes(); };   // the second half of a double tap is no answer either
  return createPortal(<dialog id="ask" ref={box} tabIndex={-1} aria-labelledby="asktitle" aria-describedby="askwhat" onCancel={e => { e.preventDefault(); onNo(); }} onClick={(e: MouseEvent) => { if (e.target === box.current) onNo(); }}>
    <div>
      <h2 id="asktitle">{title}</h2>
      <div id="askwhat"><p>{about}</p><p>{detail}</p></div>
      <button id="yes" onClick={sure}>{yes}</button>
      <button id="no" onClick={onNo}>{no}</button>
    </div>
  </dialog>, document.body);   // outside the card and the menu, so their styles don't reach it
}
