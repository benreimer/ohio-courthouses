// Every line marked @ts-expect-error is a setting saved under a wrong name, or with the wrong thing in it. Each has to stop "npm run types", because on the phone it would fail without a word.
// If one of them ever gets past, TypeScript says its mark isn't needed, and that stops it too. Nothing in here is run.
import {setSetting} from '../../app/store.ts';
import {firstSettings, readSettings} from '../../app/settings.ts';
import type {Near, OpenTrip, Reach, Settings} from '../../app/types.ts';
declare const near: Near, reach: Reach, trip: OpenTrip, some: Partial<Settings>;

setSetting('near', near); setSetting('trip', trip); setSetting('trip', null); setSetting('goal', 'all'); setSetting('mapsApp', 'waze'); setSetting('lastBackup', ''); setSetting('me', '');
const first: Settings = firstSettings(), read: Partial<Settings> = readSettings({}, []); void [first, read, some];
// @ts-expect-error
setSetting('lastBackUp', '');
// @ts-expect-error
setSetting('goal', 'ours');
// @ts-expect-error
setSetting('mapsApp', 'bing');
// @ts-expect-error
setSetting('near', reach);
// @ts-expect-error
setSetting('trip', 'oh-loop-central');
