// What each part of the screen can do, wired to the shared data: actions.ts has the shapes. This is
// also where the focus and the page move when a tap leads to another screen.
import {flushSync} from 'react-dom';
import {offerOf} from './checkIn.ts';
import {today} from './dates.ts';
import {backupFile, spreadsheetFile} from './files.ts';
import {findTrip} from './findTrip.ts';
import {courthouse} from './ids.ts';
import {permission, whereAmI} from './location.ts';
import {lookout} from './lookout.ts';
import {openMenu} from './Menu.tsx';
import {nearOf, spotLabel} from './nearView.ts';
import {note} from './note.ts';
import {withCities} from './ohio.ts';
import {shrink} from './photos.ts';
import {redoTrip} from './redoTrip.ts';
import {routeFinder} from './routeFinder.ts';
import {spotEnd} from './routeForm.ts';
import {routeService} from './routeService.ts';
import {shared} from './state.ts';
import {settled} from './store.ts';
import {updates} from './updates.ts';
import {makeVisit} from './visits.ts';
import type {
  BackupActions,
  CardActions,
  FriendsActions,
  HeaderActions,
  MapActions,
  NearActions,
  NoteActions,
  PlanActions,
  RouteActions,
  SettingsActions,
  TripActions,
  UpdateActions,
} from './actions.ts';
import type {CountyCode} from './ids.ts';

export const motion = () =>
  matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
const finishTyping = () => {
  note.finish();
};
const stopPicking = () => shared.aim('');
const updateActions: UpdateActions = {
  checkForUpdate: updates.check,
  async reload() {
    note.finish();
    await settled();
    location.reload();
  },
};
export const noteActions: NoteActions = {
  stopPicking,
  reload: updateActions.reload,
  checkIn() {
    const county = offerOf(shared.get());
    if (!county) return;
    note.finish();
    shared.saveVisit(courthouse(county.fips), makeVisit(today()));
    openFromList(county.fips); // for a note or a photo
  },
};
const watching = lookout(shared, {permission, whereAmI, clock: () => Date.now()});
export const watchForCheckIn = {
  back: () => {
    watching.back();
  },
  end: () => shared.foundAt(null),
};
export const openFromList = (id: CountyCode) => shared.openCounty(id, 'list');
export const mapActions: MapActions = {
  open: id => shared.openCounty(id, 'map'),
  startAt(spot) {
    const {picking, towns} = shared.get();
    if (picking === 'from' || picking === 'to')
      shared.moveRoute({[picking]: spotEnd(withCities(towns), spot)});
    else
      shared.moveNear({
        on: true,
        ...spot,
        label: spotLabel(towns, spot),
        gps: false,
        setAt: '',
      });
  },
  stopPicking,
};

/* ---------- the whole map ---------- */
export const headerActions: HeaderActions = {...noteActions, openBackup: () => openMenu('zip')};
export const nearActions: NearActions = {
  nearNow: () => nearOf(shared.get()),
  move: shared.moveNear,
  aim: on => shared.aim(on ? 'near' : ''),
  foundAt: shared.foundAt,
};
const {merge, edit, remove, restore, backedUp, useMapsApp} = shared;
export const menuActions: BackupActions &
  FriendsActions &
  SettingsActions &
  PlanActions &
  UpdateActions = {
  ...updateActions,
  plan: () => tripActions.choose(),
  finishTyping,
  merge,
  edit,
  remove,
  restore,
  backedUp,
  useMapsApp,
  offerCheckIn: watching.turn,
  // after anything still being saved or restored, so a visit that doesn't fit is not in it
  backup: () => shared.atRest(() => backupFile(shared.get)),
  spreadsheet: () => spreadsheetFile(shared.get()),
};

/* ---------- the trip screens ---------- */
const focus = (id: string) => document.getElementById(id)?.focus({preventScroll: true});
// another screen, or another state of the same one, from its top
function turnTo(change: () => void, id = 'trip') {
  flushSync(change);
  focus(id);
  scrollTo(0, 0);
}
const finder = routeFinder(routeService());
export const tripActions: TripActions = {
  showingNow: () => shared.get().showing,
  openNow() {
    const {showing} = shared.get();
    return showing.what === 'trip' ? showing : null;
  },
  choose: () => turnTo(shared.planTrip),
  open: id => turnTo(() => shared.openTrip(id)),
  route: ends => turnTo(() => shared.planRoute(ends)),
  back: () => turnTo(shared.back),
  // to the button that opened the menu they are in
  close: () => turnTo(shared.closeTrip, 'menuon'),
  startAt: shared.startTripAt,
  foundAt: shared.foundAt,
  see: openFromList,
  // the form it was in goes away
  async save(name) {
    const why = await shared.saveTrip(name);
    if (!why) focus('trip');
    return why;
  },
  forget: () => turnTo(shared.startOver),
  rename: shared.renameTrip,
  recalculate: id => redoTrip(shared, finder, id),
  async remove(id) {
    const why = await shared.removeTrip(id);
    if (!why && shared.get().showing.what === 'trips') turnTo(() => {});
    return why;
  },
};
export const routeActions: RouteActions = {
  routeNow: () => shared.get().route,
  move: shared.moveRoute,
  aim: shared.aim,
  foundAt: shared.foundAt,
  async find() {
    const found = await findTrip(shared, finder);
    if (!found.ok) return found.why;
    turnTo(() => shared.makeTrip(found.trip));
    return null;
  },
  clear: shared.startOver,
};

/* ---------- the card, which comes up over any of them ---------- */
export const cardActions: CardActions = {
  finishTyping,
  useMapsApp,
  save: shared.saveVisit,
  typeNote: note.type,
  leaveNote: () => {
    note.leave();
  },
  close() {
    // back to the row it was opened from
    const {open} = shared.get();
    shared.closeCounty();
    if (open?.from === 'list')
      document
        .querySelector<HTMLElement>(`#rows [data-f="${open.id}"]`)
        ?.focus({preventScroll: true});
  },
  visitNow(id) {
    note.finish();
    return shared.get().visits.get(id) ?? null;
  },
  addPhotos(id, files) {
    note.finish();
    return shared.addPhotos(id, files, shrink);
  },
};
