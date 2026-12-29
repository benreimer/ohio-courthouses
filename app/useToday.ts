// Today's date. The app can sit in the background past midnight, so whatever shows it is drawn again when the app comes back.
import {useEffect, useState} from 'react';
import {today} from './logic.js';
export function useToday(): string {
  const [day, setDay] = useState(() => today());
  useEffect(() => { const look = () => setDay(today()); document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look); }, []);
  return day;
}
