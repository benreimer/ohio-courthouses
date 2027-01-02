// Every line marked @ts-expect-error is a setting saved under a wrong name, or with the wrong thing
// in it. Each has to stop "npm run types", because on the phone it would fail without a word.
// If one of them ever gets past, TypeScript says its mark isn't needed, and that stops
// it too. Nothing in here is run.
import {setSetting} from '../../app/state/store.ts';
import {firstSettings, readSettings} from '../../app/state/savedSettings.ts';
import type {Near, OpenTrip, Reach, SavedSettings} from '../../app/shared/types.ts';
declare const near: Near;
declare const reach: Reach;
declare const trip: OpenTrip;
declare const some: Partial<SavedSettings>;

setSetting('near', near);
setSetting('trip', trip);
setSetting('trip', null);
setSetting('goal', 'all');
setSetting('mapsApp', 'waze');
setSetting('lastBackup', '');
setSetting('me', '');
const first: SavedSettings = firstSettings();
const read: Partial<SavedSettings> = readSettings({}, {trips: [], by: new Map()});
void [first, read, some];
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
