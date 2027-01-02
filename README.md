# Ohio courthouses

A home-screen web app for tracking visits to Ohio's 88 county courthouses and its 18 presidential sites: https://benreimer.github.io/ohio-courthouses/

Open the address on a phone, add it to the home screen, and use it from the icon. It works with no signal once it has been opened.

**Each person's visits, notes, photos and location stay on their own phone.** There is no account and no server, so the backup file is the only second copy. One thing is sent, and only when someone asks for it: the start, the end and the stops of a custom trip go to a route service. Look for new courthouses sends the courthouses not visited yet, in place of the stops.

**Friends swap backup files.** "Merge a friend's file" shows their visits next to yours. The two lists are stored apart, and a backup holds only its owner's visits. It also has the owner's saved trips, which a merge leaves alone.

## Folders

- `app/` is the app
- `dist/` is what phones load. `npm run build` makes it from `app/`, and it isn't kept in the repository
- `data/` holds the courthouse, presidential site, county, town and trip lists, and the scripts that check them and write the JSON files in `app/public/`
- `tests/types/` holds mix-ups that TypeScript has to refuse. `npm run types` checks them
- `tests/unit/` checks the rules, storage, the data and the release files, in a few seconds
- `tests/integration/` runs the whole app at phone size in a browser, in a few minutes. Every one of them also looks for anything covered, cut off, past the side of the screen, or turned off without looking it (`looks.js`), so a new screen is checked as soon as a test opens it. `layout.test.js` is for what that can't see, such as spacing

In the styles, `--l` and `--r` are the space at the sides of the screen, which is wider where a phone keeps some for itself. Use them for anything that reaches an edge. `.bar` is the row with the × that stays at the top of the Menu and the card.

In `app/`, a folder has everything about one subject: its rules, its words and what draws it. Each folder may only use the ones below it in this list:

| Folder        | What is in it                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `app/` itself | What a phone starts with: `index.html` with the styles, `main.js` and `sw.js`                                             |
| `screens/`    | The start screen, the main screen, the trip screens, the menu and the settings, and what connects them to the shared data |
| `card/`       | The card of a place, with its photos                                                                                      |
| `numbers/`    | Your numbers, the badges and the miles driven                                                                             |
| `state/`      | The data that the screens share, and the phone's storage                                                                  |
| `list/`       | The list of places                                                                                                        |
| `friends/`    | Friends, and merging their files                                                                                          |
| `backup/`     | Backup files of every age, restore and the spreadsheet                                                                    |
| `trips/`      | Pre-built, custom and saved trips                                                                                         |
| `near/`       | Near me, where the phone is, and the offer to check in                                                                    |
| `routing/`    | Finding a route                                                                                                           |
| `map/`        | The map and its layers                                                                                                    |
| `updates/`    | New versions, and what changed in them                                                                                    |
| `places/`     | The places to visit, and what is true of them: visits, distances, addresses                                               |
| `ui/`         | Small parts that any screen can use, such as the box that asks before something is deleted                                |
| `shared/`     | The shapes of the data, the IDs, dates and names                                                                          |
| `public/`     | The lists and the icons, which go to phones as they are                                                                   |

`FOLDERS` in `structure.test.js` has the same list, and a test fails if a folder uses one above it. So two folders never lean on each other. No two files have the same name, so below they go by their name alone.

The rules are in a file for each job: `dates.ts`, `names.ts`, `directions.ts`, `visits.ts`, `distance.ts`, `backup.ts` and the files it reads formats with, `restore.ts`, `spreadsheet.ts`, `friends.ts`, `checkIn.ts`, `numbers.ts`, `badges.ts`, `drives.ts`, `lists.ts`, `sites.ts`, `trips.ts`, the files that find a route (below), `savedTrips.ts`, `tripBackup.ts` and `savedSettings.ts`. None of them touches the screen or the phone's storage, and a test keeps each one to its job. An action that saves something answers `{ok: true}`, with what there is to say about it, or `{ok: false}` and why (`Saved` in `types.ts`). So a screen can tell whether it worked, and a form stays open when it didn't. The words for it are in the files that end in `View.ts`, never where things are saved. Every kind of ID is made and checked in `ids.ts`, and the shapes that files share are in `types.ts`, so no two files lean on each other. `state.ts` holds everything the screens share, and the only actions that can change it; it never changes anything where it is, but puts a new copy in its place. The actions are in a file for each subject: `changeVisits.ts`, `changeFriends.ts`, `changeTrips.ts`, `changeRoute.ts`, `changeMiles.ts`, `changeNear.ts`, `changeList.ts` and `changeChoices.ts`. `core.ts` has what they are all made with, such as the queue that makes changes one at a time. Only `state.ts` uses those files, and everyone else goes through it. `store.ts` writes the data to the phone, and only these actions ask it to. Everything is TypeScript, with React for the screen, except the two files that start things: `main.js` starts the app, and `sw.js` keeps a copy of it on the phone. `main.js` does nothing else, and `index.html` only holds the styles and a place for React to draw.

Near me, trips and the making of a custom trip are three kinds of search. `search.ts` lists what a search has to answer: which places, in what order, what to say beside each one, and what to draw on the map. The list, the map and the card only ask those questions, so they never know which kind it is. To add another kind, name it in `Showing` in `types.ts`, write its answers in a file of its own, and draw it on `MainScreen.tsx` or `TripScreens.tsx`. TypeScript points to the two places that need it first: `showing.ts`, and `onTrips` in `trips.ts`, which says whether it is one of the trip screens. If it draws something new, add that to `Drawing` in `search.ts` and to the map.

- `types.ts` has the shapes of what the app keeps: counties, visits, friends and photos
- `ids.ts` has every kind of ID. A county's code, a place to visit, a friend and a saved trip look alike, so each has its own type, and `npm run types` fails if one is passed for the other. Only this file knows how a second building's ID is made
- `ohio.ts` has the numbers that are only true of Ohio
- `savedSettings.ts` lists every choice the phone remembers, with its starting value and how to check a saved one. To add one, name it in `SavedSettings` in `types.ts`, and TypeScript asks for the rest. The names can't change, because phones already hold them. `restored` has the moment a backup file last put each visit here, so a visit that is years old still counts as not backed up. `tripsBackup` is the last backup with the saved trips in it, because the ones from before 1.6.0 had none
- `visits.ts` reads every visit, from the phone, a backup or a friend's list, and says how one is written down. To add something to a visit, name it in `Visit` in `types.ts` and read it in `makeVisit`. The phone then has it. A test fails until backups have it too, which takes a new format (see "When a backup has to change"), so an older app refuses the file instead of dropping what it doesn't know. Showing it on the card and a column in the spreadsheet are separate
- `backupKinds.ts` lists every kind of backup there has ever been. `backupFormat1.ts` to `backupFormat4.ts` each say what one format looks like, and the older ones how they become the next. Writing a backup is in the newest one. `backup.ts` opens a file of any age, has it brought up to the newest format, and checks once what it says. `restore.ts` works out what a restore changes on this phone, and `friends.ts` what a merge does
- `spreadsheet.ts` writes the spreadsheet, which can't be read back
- `*View.ts` files work out what a part of the screen should say, with no screen in them
- `*.tsx` files draw it
- `screens.tsx` picks what is on the screen, the main one or a trip screen, puts the card over it, and is the one place React starts
- `MainScreen.tsx` lays out the main screen: the count, the menu, the map, near me and the list. `TripScreens.tsx` lays out the three trip screens, each with a bar at the top that stays. `MapAndList.tsx` has the map and the list, for both
- `useShared.ts` is how a part of the screen reads `state.ts`. It is drawn again only when what it reads changes. `screenActions.ts` is what each part can do, wired to `state.ts`, and the only file that moves the page or the focus to another screen. The shapes are with each part: `backupActions.ts`, `friendsActions.ts`, `cardActions.ts` and so on, and `actions.ts` for the start screen, the header, the menu and Settings
- A county and a place are two things. A `County` is an area on the map, and nothing is visited there. A `Site` is somewhere to visit, with an ID, a town and an address, and only places have visits. `sites.ts` makes the list of places from the files that come with the app. A courthouse goes by the code of its county, because saved visits and backups do. Any other place has an ID of its own, which never changes, such as `oh-taft-home`
- There are two lists of places, courthouses and presidential sites. One is open at a time, or Everything, which has the places of all of them. `entries.ts` describes them, one entry for each: its file, how its places show on the map, its words, and how your numbers group it. Nothing else names a list, and a test fails if something does. `lists.ts` answers what belongs to which. `StartScreen.tsx` asks which one, the first time and after a tap on the title. `usePlaces` has the places of the open list, so the map, the list, near me, search and your numbers only ever see those. Check in, backups and friends know all of them. A custom trip belongs to the list that all its stops are on, and `tripsOn` in `trips.ts` works that out. One with stops of two lists is only in Everything
- Everything has a switch for each list (`Switches.tsx`). `off` in the shared data says which ones are off, and `listsOn` in `lists.ts` which lists are there now. Something is always on. A trip has all its stops whatever is off (`offNow` in `showing.ts`, and `allPlacesOf`), and the form for a custom one only looks for what is on. In Everything a courthouse goes by its full name, and the rows are in the order of the names
- To add a list: make its file the way `data/build_presidential.py` does, name that file in `sw.js`, and describe it in `entries.ts`. TypeScript asks for everything it needs. A place that is on an earlier list too has only its ID in the file, and stays one place with one visit. `tests/third-list.mjs` adds a made-up list to a copy of the app this way, and tests go through it. Visits and friends' files hold the IDs of the places, so those never change
- To add a place to a list, add its line in `data/presidential.txt` and run the script. A version without it leaves its visits out of a backup it restores and says so, so a place needs no new backup format
- `places.ts` works out what the shared data says about each place, for the map, the list and the counts alike. If one friend is picked under Show, it leaves the others out, and Only mine leaves out all of them. The card always shows everyone
- The map is one map with layers on it. `MapBase.tsx` knows position, zoom, fingers and taps, and no counties or places. `OhioMap.tsx` puts the layers on it from the bottom up: `CountyLayer.tsx`, `LineLayer.tsx` (the circle of near me, or the road of a trip), `PlaceLayer.tsx` (dots, marks, or the numbers of the stops) and `NameLayer.tsx`. `mapItems.ts` makes a list for each layer, with who has been there. A county looks like its courthouse, so the two can't disagree. Any other place has a mark of its own, with a check once you have been there. Marks, dots and numbers of friends that would cover each other move apart (`laidOut` in `mapItems.ts`), and a tap beside a mark asks which place was meant if there is another one close or a courthouse in that county (`WhichPlace.tsx`). Something new on the map is a layer of its own
- `mapLook.ts` turns who has been into a look: white for you, a friend's color for them, stripes for both, and gray for several friends. In a county they get a number. `headerView.ts` has the key to it. An open trip hides the numbers, because a number is a stop then. `mapView.ts` has the sums: where a spot goes on the map, and which part is in view
- `TripList.tsx` is the first trip screen: your own trips on the open list, and below them the custom trip and the pre-built loops, which are all about courthouses. `OneTrip.tsx` is the trip that is open. `trips.ts` has the order of the stops, and `tripView.ts` which one is next, and the words. Which trip is open stays on the phone and is left out of backups
- `directions.ts` has the links to the maps apps: one courthouse, or the next stops of a trip in one go. Google Maps takes ten places in a link and Apple Maps at least as many, and Waze takes one. Google Maps reads an address anew each time and now and then takes it for another place, so it also gets the ID it has for the building (`data/google-ids.txt`, where it says how they were found and tried). Waze has no IDs and gets the position. Apple Maps gets the address: its IDs are often of an office in the building, and an office can move. On a trip from A to B the last place is B: a town by its name, and someone's own spot by its position. It only goes to the maps app after a tap
- `CustomTrip.tsx` is the form for a trip from A to B, and `routeForm.ts` has its rules: what is on it, and the request that comes from it. `routeView.ts` has the words. The map is on the form only while a spot is picked on it. The form stays on this phone as the setting `route`, and the trip made from it as `custom`, until that trip is saved or another one is made. They can say where someone lives, so they are left out of backups. Clear, and Remove on a trip that was never saved, forget both (`startOver` in `state.ts`)
- Finding a route is a service of its own, `routeFinder.ts`. A `RouteRequest` goes in: the two ends, the courthouses it may stop at, and how to choose among them. A `Route` comes out, or the reason why there is none: its stops in driving order, its miles and minutes, its line, and the request it answers. Both are in `route.ts`. The finder knows no form, no visits and no screen, so anything can ask it, and it is given the route service it asks. `findTrip.ts` is how the form uses it: it makes the request, drops the answer if the form has changed since, and turns the route into a trip that runs one way (`way` in `Trip`). `redoTrip.ts` is how Recalculate on a saved trip uses it: the same ends and the same stops (`choose: {by: 'all'}`), so only their order and the drive change. To find other courthouses, send another request. To choose them in another way, add it to `choose` in `RouteRequest` and to `chooseStops.ts`. An answer can have a few routes, to pick from
- `findNew.ts` is how Look for new courthouses uses it, on the form and on a trip whose stops are all visited. It sends every courthouse not visited yet and asks for the most of them in the time there is (`choose: {by: 'time'}`): 30 minutes, 1 hour and 2 hours more than driving straight there. So there are at most three trips, and a longer one is only there if it gets to more of them. `mostStops.ts` finds the most stops that fit, from the drive times alone. `NewTrips.tsx` is the button and the screen to pick one on (`choices` in `Showing`), and `choicesView.ts` has the words. Those trips are only kept while the app is open, and the one that is picked becomes the custom trip
- `routeService.ts` is the only file that knows the route service, and it is only asked after a tap on Find courthouses, Recalculate or Look for new courthouses. The questions are the road from A to B, which says which courthouses are close enough; the drive times between all of those (`table` in OSRM); and the drive through them in the best order. `bestOrder.ts` works that order out from the times, because their order along the road can zigzag, and OSRM's own `trip` only comes close from ten places on: one trip through eight courthouses came back 1 h 49 min too long. Up to 12 stops it is the best of every order, and with more it comes close, and is never longer than the order the stops came in. New courthouses take one question for the times and one for each trip. It takes about 100 places in one question, so with more than that only the closest to the way are asked about. The last question allows turning around at a stop (`continue_straight=false`), or else the drive is a few minutes longer than the drive times said. The service is OSRM's public server, run by FOSSGIS for light use: at most one question a second, with a visible credit and a link to report map errors (https://map.project-osrm.org/about.html). The tests put a pretend one in its place, so they never ask the real one
- `roadLine.ts` has what can be said of a road as a line, such as how far a place is from it and the same road with fewer points. `keptRoads.ts` checks the ends and roads that the phone kept
- `TownBox.tsx` and `HowFar.tsx` are the box to type a town in and the distance slider, for near me and custom trips alike. The bigger cities around Ohio, which only a custom trip offers, are in `ohio.ts`
- `SavedTrips.tsx` lists your own trips, first the one that isn't saved yet, each with its buttons to rename and remove it. The trip that is open has the same ones right under the map, or Save if it isn't saved. `savedTrips.ts` has the rules, and `savedTripsView.ts` the words. Each one is a copy with a row of its own in the phone's storage, so saving one never touches another, and an update to the pre-built trips never changes one under way
- `tripBackup.ts` says what of a saved trip goes in a backup. The file can go to friends, so a start or an end at someone's own spot goes in as the closest town. The road between it and the courthouse next to it is left out, and the miles and minutes there are rounded to the nearest five. Exact ones, from several trips, would give the spot away. The trip on the phone isn't touched, and a restore never replaces a trip that is there
- `NameForm.tsx` asks for a name, for a friend and a saved trip alike
- `ColorPick.tsx` picks a friend's color. The five are listed in `friends.ts`, named in `friendsView.ts`, and what they look like is in `index.html`. County names are written on them, so a test checks that they stay readable
- `files.ts` makes the backup and the spreadsheet, and `share.ts` hands them over. A photo the phone has lost can't go in a backup, so `backupView.ts` says where to look, and the backup names it without a file. Restore and merge can then tell it from one that was deleted, and keep the copy that is here (`withOwn` in `backup.ts`). A backup is made in turn with restores (`atRest` in `state.ts`), so neither sees the other half done
- The files that end in `Actions.ts` list what each part of the screen can ask the rest of the app to do, so nothing on the screen saves by itself
- `updates.ts` finds out whether there is a newer version: when the app starts, when someone comes back to it, and when they ask in the menu. `updateView.ts` has the words
- `note.ts` saves the note being typed: after a pause, or at once when something can't wait
- `location.ts` asks the phone where it is, one question at a time, and answers with a place or with the reason it couldn't. It also knows whether the phone would ask for permission first, which an iPhone forgets each time the app is opened. `useLocate.ts` does the waiting for near me and trips alike, and `locationView.ts` has the words
- The offer to check in is a switch in Settings, off at first. `checkIn.ts` has the rule: how close is close enough, which place is the closest, and when there is a visit to offer. `lookout.ts` looks for the phone when the app is opened or someone comes back to it, and only with the switch on. Whoever finds the phone tells `foundAt` in `state.ts`, which remembers the place and the moment, and never writes them down. The line with Mark visited is in `headerView.ts`, and nothing is marked without a tap on it
- Your numbers and the badges are worked out from the visits every time, so nothing of them is saved or backed up. Only the miles driven are, as one number for a day: `drives.ts` has the rules, `Miles.tsx` the form in your numbers, and a trip you have finished offers its miles on `OneTrip.tsx`. `numbers.ts` adds up, and `badges.ts` has the list: one line for each badge, with how many visits it takes and which ones count. The day of a badge is the day of the visit that made it enough. The regions are the stops of the pre-built trips. To add a badge, add its line there, its title in `numbersView.ts` and, if it has no number, its sign in `badgeSigns.ts`. `had` on the open card has the visits from when it was opened, which is how the card knows that a badge is new. `badgePicture.ts` draws the picture that Share sends. Only courthouses have badges so far
- `photos.ts` makes a photo small on its way in, and reads it back to show
- `PhotoViews.tsx` draws the photos on the card, and one as big as the screen
- `useFingers.ts` moves and zooms the map with fingers, a mouse or the wheel
- `Box.tsx` is a box over the whole app, which a keyboard can't leave until it is closed. The photo viewer, what's new and the question before a delete are made from it
- `Bar.tsx` is the row with the × at the top of the card, the menu and `WhatsNew.tsx`, which shows what changed on top of the menu
- `Ask.tsx` is the one box that asks before anything is deleted, and `askView.ts` has its words
- `PickBackup.tsx` asks for a backup file and reads it, for Restore and Merge alike
- `MapsMenu.tsx` is the menu of maps apps, for the card and Settings. To add an app, add its name and link in `directions.ts`
- `Safe.tsx` keeps one failing part from taking the others with it

## Tests

```
npm ci && npx playwright install chromium
npm test                  # builds the app, then runs everything
npm run types             # TypeScript's checks
npm run lint              # ESLint: likely mistakes, React's own rules, and lines that are too long
npm run format            # Prettier lays out every file the same way. "npm run style" only checks
npm run test:unit
npm run live              # builds the version people have now, which test:integration needs. GitHub says which
npm run test:integration  # BROWSER=webkit for Safari's engine
```

GitHub also runs them after every push (the Actions tab), in Chrome's engine and Safari's. A push to `main` is published only if they all pass, and the style and ESLint's checks too.

Lines are at most 100 characters, except sentences that people read, which stay whole so they can be searched for. The styles in `index.html` go to phones just as they are, so the tools leave that file alone. Any button that is off is faded there by one rule, so a new one needs no style of its own. To let ESLint skip a line, say why after `--`.

## When a backup has to change

Someone may still have a backup from any version there has ever been, so the app has to read them all. `tests/backups/` has a real one of every kind, and the tests restore each of them in full. They also have this version and the one people have now open each other's backups. A test fails when a backup is no longer what it was. Then ask: would an older version of the app lose something in the new file without saying so?

**If it would, it is a new format.** Older versions refuse it and say to update, so friends have to update before they can open one.

1. Copy `backupFormat4.ts` to `backupFormat5.ts`, and change it there.
2. In `backupFormat4.ts`, leave only what one looks like and add `toFormat5`, which says the same visit the new way. It is finished now, so add its fingerprint to `FINISHED` in `backup-kinds.test.js`. The test that fails shows it.
3. In `backupKinds.ts`, add a line for the new format, give the last one before it `next: toFormat5`, and point `Entry`, `TripEntry` and `writeBackup` to the new file.
4. In `backup.ts`, read and check what is new. If a visit, a saved trip or a day's miles says something new, name it in `backup-kinds.test.js` too. So far a saved trip looks the same in every format that has one. If it is said another way in the next, `upToDate` has to bring the older one along, as it does for a visit.
5. Add a sample: copy the newest `.saved.json` in `tests/backups/`, put what is new in it, and run `npm run sample -- 5-normal`. It prints what to add where.
6. Name the new file in `RULES` in `structure.test.js`.

Format 3 was the first one made this way: 1.6.0 put the saved trips next to the visits. Format 4 came with 1.14.0: a visit names any place and not only a courthouse, and the miles driven are in it.

**If it wouldn't, it is another kind of the same format.** Add a line for it in `backupKinds.ts`, and a sample.

The tests only know the cases they are given. If a backup can leave something out, or has something only now and then, such as a photo the phone has lost, that case needs a sample of its own.

Samples and finished formats never change, and a test checks that. Everything in the samples is made up.

## Packages

`package-lock.json` has the exact version of every package, and of the ones those rely on. `npm ci` installs just those, here and on GitHub, so nothing changes unless a file does.

Once a month Dependabot opens a pull request for each newer version, with React's four packages in one, and the tests run on it. To change one by hand, run `npm install --save-exact <name>@<version>` and commit both `package.json` and `package-lock.json`.

## Checking the places

Addresses, and what the maps apps make of them, change without anyone telling the app. So every three months, and before a release that changes places, they are compared with other sources. A difference is only reported. A person decides, because each source has been wrong somewhere.

`python3 data/place_links.py` prints the links to open, with the addresses that should come up:

- **Google Maps:** each stop has the Statehouse as its address and the ID of a place. All stops should be those places. One that says Ohio Statehouse has an ID that no longer works. Google goes by the address then, which is right most of the time. Look up a new ID the way `data/google-ids.txt` says. The presidential sites have theirs in `data/presidential.txt`.
- **Apple Maps:** each drive comes twice, by address and by pin. If one is more than a mile longer, an address is read as another place, or a pin is off. It reads only the ZIP code of an address without a house number, so the app sends the position then (Spiegel Grove in Fremont).
- **The state's page:** compare the addresses with [the Ohio Supreme Court's list of courthouses](https://www.supremecourt.ohio.gov/courts/judicial-system/ohio-trial-courts/courthouses/). These differ on purpose or don't matter: Delaware, Fairfield and Miami (the app has the historic courthouse, and the one in use as the second building), Tuscarawas (101 E High Ave is right, and 125 is the clerk), Noble (offices on that square have numbers of their own), Licking (no address there), and the spelling of Belmont, Clermont, Mahoning, Paulding, Shelby, Trumbull and Wood.
- **The presidential sites:** open each website, which the card links to. A site can close, move or change its name.
- **The age of the IDs:** `data/google-ids.txt` has the date. Google says to look them up again after 12 months.

Last done on January 2, 2027. All 119 IDs worked. Apple Maps was only tried for Fairfield, Greene, Guernsey and Jackson, and for the presidential sites around Cincinnati, Georgetown, Marion and Fremont, and was right but for Spiegel Grove.

## Releasing

To release a change, set a new version in both `app/sw.js` (`VERSION`) and `app/index.html` (`app-version`), and say what changed in `app/updates/changes.ts`. The app shows the last five versions when its version number is tapped. `build.mjs` leaves the older ones out of the download, so there is nothing to delete. Versions were 0.0.x until every screen was in React, and that release is 1.0.0. Releases before 0.0.8 were called app-1 to app-7. Phones pick it up the next time the app is opened with a signal.

Nothing personal belongs in this repository. Tests use made-up visits and public places, and a unit test looks for private details.

## Where the data comes from

- Courthouse names, addresses and years: the Ohio Supreme Court's courthouse page, checked against the Ohio Judicial Conference directory and county websites
- County outlines: the State of Ohio's county boundary layer (maps.ohio.gov), simplified
- Courthouse positions and towns: the U.S. Census Bureau
- Presidential sites: the websites of the sites, the Ohio History Connection and the National Park Service. `data/presidential.txt` says where each position comes from
- Trips: the stop order, miles and minutes come from [OpenStreetMap](https://www.openstreetmap.org/copyright) roads, through the OSRM and Valhalla route services, in December 2026. Regions follow ServeOhio's county list
- Custom trips: the roads, miles and minutes come from the same OpenStreetMap data, through the OSRM route service that FOSSGIS runs, when someone asks for one

`data/trips.txt` and `app/public/trips.json` contain information from OpenStreetMap, © OpenStreetMap contributors, which is made available under the [Open Database License](https://opendatacommons.org/licenses/odbl/) (ODbL). [Its rules](https://www.openstreetmap.org/copyright) ask for that credit and the name of the license wherever the data is used. `Credits.tsx` has the words the app shows: right below the map whenever a road or a trip is on it, on the list of trips, and on the form for a custom one.
