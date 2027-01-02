// What each part of the screen can do, wired to the shared data: actions.ts has the shapes. This is
// also where the focus and the page move when a tap leads to another screen.
import {flushSync} from 'react-dom';
import {offerOf} from '../near/checkIn.ts';
import {today} from '../shared/dates.ts';
import {backupFile, spreadsheetFile} from '../state/files.ts';
import {findNew} from '../trips/findNew.ts';
import {findTrip} from '../trips/findTrip.ts';
import {permission, whereAmI} from '../near/location.ts';
import {lookout} from '../near/lookout.ts';
import {openMenu} from './Menu.tsx';
import {nearOf, spotLabel} from '../near/nearView.ts';
import {note} from '../state/note.ts';
import {withCities} from '../places/ohio.ts';
import {shrink} from '../card/photos.ts';
import {redoTrip} from '../trips/redoTrip.ts';
import {routeFinder} from '../routing/routeFinder.ts';
import {spotEnd} from '../trips/routeForm.ts';
import {routeService} from '../routing/routeService.ts';
import {shared} from '../state/state.ts';
import {settled} from '../state/store.ts';
import {updates} from '../updates/updates.ts';
import {makeVisit} from '../places/visits.ts';
import type {BackupActions} from '../backup/backupActions.ts';
import type {CardActions} from '../card/cardActions.ts';
import type {FriendsActions} from '../friends/friendsActions.ts';
import type {MapActions} from '../map/mapActions.ts';
import type {NearActions} from '../near/nearActions.ts';
import type {
  HeaderActions,
  ListActions,
  NoteActions,
  PlanActions,
  SettingsActions,
} from './actions.ts';
import type {MilesActions, NewActions, RouteActions, TripActions} from '../trips/tripActions.ts';
import type {UpdateActions} from '../updates/updateActions.ts';
import type {PlaceId} from '../shared/ids.ts';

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
    const site = offerOf(shared.get());
    if (!site) return;
    note.finish();
    // for a note or a photo. First, so the card can tell a badge that comes with the visit
    openFromList(site.id);
    shared.saveVisit(site.id, makeVisit(today()));
  },
};
const watching = lookout(shared, {permission, whereAmI, clock: () => Date.now()});
export const watchForCheckIn = {
  back: () => {
    watching.back();
  },
  end: () => shared.foundAt(null),
};
export const openFromList = (id: PlaceId) => shared.openPlace(id, 'list');
export const mapActions: Omit<MapActions, 'choose'> = {
  open: id => shared.openPlace(id, 'map'),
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

export const milesActions: MilesActions = {saveDrive: shared.saveDrive};

/* ---------- another screen ---------- */
const focus = (id: string) => document.getElementById(id)?.focus({preventScroll: true});
// another screen, or another state of the same one, from its top
function turnTo(change: () => void, id = 'trip') {
  flushSync(change);
  focus(id);
  scrollTo(0, 0);
}
export const listActions: ListActions = {
  pick: () => turnTo(shared.pickList, 'start'),
  // to the title, which is the way back
  choose: list => turnTo(() => shared.chooseList(list), 'lists'),
  flip: shared.switchList,
};

/* ---------- the trip screens ---------- */
const finder = routeFinder(routeService());
const newActions: NewActions = {
  async findNew(ends, before) {
    const found = await findNew(shared, finder, ends, before);
    if (!found.ok) return found.why;
    turnTo(() => shared.offerTrips(found.choices));
    return null;
  },
  pick: trip => turnTo(() => shared.makeTrip(trip, 'choices')),
};
export const tripActions: TripActions = {
  ...milesActions,
  ...newActions,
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
    const saved = await shared.saveTrip(name);
    if (saved.ok) focus('trip');
    return saved;
  },
  forget: () => turnTo(shared.startOver),
  rename: shared.renameTrip,
  recalculate: id => redoTrip(shared, finder, id),
  async remove(id) {
    const gone = await shared.removeTrip(id);
    if (gone.ok && shared.get().showing.what === 'trips') turnTo(() => {});
    return gone;
  },
};
export const routeActions: RouteActions = {
  ...newActions,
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
    shared.closePlace();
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
