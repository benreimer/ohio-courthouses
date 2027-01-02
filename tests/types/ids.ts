// County codes and place IDs look alike, and on the phone both are plain text. Every line
// marked @ts-expect-error is a mix-up that has to stop "npm run types".
// If one of them ever gets past, TypeScript says its mark isn't needed, and that stops
// it too. Nothing in here is run.
import {
  courthouse,
  secondBuilding,
  type CountyCode,
  type FriendId,
  type PlaceId,
  type TripId,
} from '../../app/shared/ids.ts';
import {friendsAt} from '../../app/places/places.ts';
import {planRestore} from '../../app/backup/restore.ts';
import {saveVisit} from '../../app/state/store.ts';
import {shared} from '../../app/state/state.ts';
import type {CardActions} from '../../app/card/cardActions.ts';
import type {FriendsActions} from '../../app/friends/friendsActions.ts';
import type {MapActions} from '../../app/map/mapActions.ts';
import type {TripActions} from '../../app/trips/tripActions.ts';
import type {Friend, Visit} from '../../app/shared/types.ts';
declare const friendId: FriendId;
declare const name: string;
declare const friends: FriendsActions;
declare const file: Parameters<FriendsActions['merge']>[0];
declare const county: CountyCode;
declare const place: PlaceId;
declare const visit: Visit;
declare const friend: Friend;
declare const card: CardActions;
declare const map: MapActions;
declare const backup: Parameters<typeof planRestore>[0];
const {visits, byId, adding} = shared.get();

/* ---------- each one where it belongs ---------- */
shared.openPlace(place, 'list');
map.open(place);
byId.get(place);
shared.saveVisit(place, visit);
saveVisit(place, visit);
card.save(place, visit);
visits.get(place);
adding.get(place);
friend.visits[place];
friendsAt([friend], place);
visits.get(courthouse(county));
visits.get(secondBuilding(place));
planRestore(backup, byId, visits);

/* ---------- a county where a place belongs ---------- */
// @ts-expect-error
shared.openPlace(county, 'map');
// @ts-expect-error
map.open(county);
// @ts-expect-error
byId.get(county);
// @ts-expect-error
shared.saveVisit(county, visit);
// @ts-expect-error
saveVisit(county, visit);
// @ts-expect-error
card.save(county, visit);
// @ts-expect-error
visits.get(county);
// @ts-expect-error
adding.get(county);
// @ts-expect-error
friend.visits[county];
// @ts-expect-error
friendsAt([friend], county);
// @ts-expect-error
secondBuilding(county);

/* ---------- a place where a county belongs ---------- */
// @ts-expect-error
courthouse(place);

/* ---------- a visit where a place belongs ---------- */
// @ts-expect-error
planRestore(backup, visits, byId);

/* ---------- plain text, which could be anything ---------- */
// @ts-expect-error
shared.openPlace('39049', 'list');
// @ts-expect-error
visits.get('39049');

/* ---------- a friend's name where their ID belongs ---------- */
friends.edit(friendId, {name});
friends.remove(friendId);
friends.merge(file, friendId, name);
friends.merge(file, undefined, name);
shared.get().friends.get(friendId);
// @ts-expect-error
friends.edit(name, {name: friendId});
// @ts-expect-error
friends.remove(name);
// @ts-expect-error
friends.merge(file, name, friendId);
// @ts-expect-error
shared.get().friends.get(name);

/* ---------- a saved trip's ID ---------- */
// which is not its name, a friend's ID or a pre-built trip's name
declare const tripId: TripId;
declare const trips: TripActions;
trips.rename(tripId, name);
trips.remove(tripId);
trips.open(tripId);
trips.open('oh-loop-central');
shared.get().savedTrips.get(tripId);
// @ts-expect-error
trips.rename(name, tripId);
// @ts-expect-error
trips.remove(friendId);
// @ts-expect-error
trips.remove('oh-loop-central');
// @ts-expect-error
shared.get().savedTrips.get(name);
