// Does something when the app is opened, and each time someone comes back to it.
import {useEffect, useRef} from 'react';
export function useComingBack(ready: boolean, act: () => void) {
  const latest = useRef(act);
  useEffect(() => {
    latest.current = act;
  });
  useEffect(() => {
    if (!ready) return;
    const back = () => {
      if (!document.hidden) latest.current();
    };
    back();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [ready]);
}
