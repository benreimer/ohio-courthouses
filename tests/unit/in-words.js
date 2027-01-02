// The shared data, with its answers in the words that the screens have for them, and '' where they
// say nothing. So a test can check what someone is told, and what an action answers is checked in
// answers.test.js.
import {restoreSaid} from '../../app/backup/backupView.ts';
import {friendNotSaved, mergeSaid, removeSaid} from '../../app/friends/friendsView.ts';
import {tripNotSaved} from '../../app/trips/savedTripsView.ts';
import {notSaved} from '../../app/ui/troubleView.ts';

const orNothing = words => answer => (answer.ok ? '' : words(answer.why));
const WORDS = {
  restore: restoreSaid,
  merge: mergeSaid,
  edit: orNothing(friendNotSaved),
  remove: removeSaid,
  saveTrip: orNothing(tripNotSaved),
  renameTrip: orNothing(tripNotSaved),
  driveTrip: orNothing(tripNotSaved),
  removeTrip: orNothing(tripNotSaved),
  saveDrive: orNothing(notSaved),
};
export const inWords = shared => ({
  ...shared,
  ...Object.fromEntries(
    Object.entries(WORDS).map(([name, say]) => [
      name,
      (...given) => shared[name](...given).then(say),
    ]),
  ),
});
