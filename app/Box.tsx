// A box over the whole app: the question before something is deleted,
// and a photo as big as the screen.
// Nothing behind it can be used or reached with a keyboard until it is closed. Escape closes it.
import {useLayoutEffect, useRef, type ComponentProps, type SyntheticEvent} from 'react';
import {createPortal} from 'react-dom';
export function Box({
  onClose,
  ...rest
}: Omit<ComponentProps<'dialog'>, 'onClose' | 'onCancel' | 'ref'> & {onClose: () => void}) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    el.showModal();
    // the box has the focus, not a button in it, so a key pressed by accident does nothing
    el.focus();
    return () => el.close(); // the focus goes back to where it was
  }, []);
  // React also passes on the Escape of a box opened from this one
  const escape = (e: SyntheticEvent) => {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    onClose();
  };
  // outside the card and the menu, so their styles don't reach it
  return createPortal(
    <dialog {...rest} ref={box} tabIndex={-1} onCancel={escape} />,
    document.body,
  );
}
