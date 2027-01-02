// What changed in each version, newest first, shown when the version number in the menu is tapped.
// Every release adds its notes here. They are for the people who use the app, and anyone can read
// them, so nothing personal goes in.
// All of them are kept here, but build.mjs puts only the last few in the app.
export const SHOWN = 5;
export type Change = {version: string; date: string; notes: string[]};
export const CHANGES: Change[] = [
  {
    version: '1.15.0',
    date: '2027-01-02',
    notes: [
      'New: Everything. It has the courthouses and the presidential sites on one map, with one count. Tap the title at the top to open it.',
      'In Everything, a switch above the map turns each of the two off or on. The count, the list and near me follow it.',
      'A custom trip that you plan in Everything can stop at both.',
      'New: 3 more presidential sites, where only a marker is left: the birthplaces of Hayes, Benjamin Harrison and Harding.',
    ],
  },
  {
    version: '1.14.2',
    date: '2027-01-01',
    notes: [
      'On a trip from A to B, the button for your maps app says “Whole trip” or “Rest of the trip” now, in place of “All 3 stops and B”.',
    ],
  },
  {
    version: '1.14.1',
    date: '2027-01-01',
    notes: [
      "If a friend's name or file can't be saved because the phone is full, what you typed stays there to try again.",
      'Nothing else looks different. The code is in folders by subject now.',
    ],
  },
  {
    version: '1.14.0',
    date: '2027-01-01',
    notes: [
      'New: 15 presidential sites, from the Grant Birthplace to the Harding Memorial. Tap the title at the top to switch lists.',
      'Each site has a dot on the map, with a check once you have been there. Its card says what it is and links to its website.',
      'New: Miles driven, in Your numbers. Type the miles of a day, or take them from a trip you have finished.',
      'Backups hold all of it. A friend needs this version to open a backup that you make with it.',
    ],
  },
  {
    version: '1.13.0',
    date: '2027-01-01',
    notes: [
      'New: Your numbers. Tap the count at the top to see your visits by region and year, and your oldest courthouse so far.',
      'New: 16 badges, such as ten courthouses, a whole region, or five in one day. The card says so when a visit earns one.',
      'Share sends a picture of a badge to anyone you like. Only the badge and its date are in it.',
    ],
  },
  {
    version: '1.12.0',
    date: '2027-01-01',
    notes: [
      'Google Maps always goes to the right building now. It used to read the address each time, and was sometimes miles off.',
      'Waze gets the position of a courthouse in place of its address.',
      'The address in Cambridge is 801 Wheeling Ave, without the East.',
    ],
  },
  {
    version: '1.11.2',
    date: '2027-01-01',
    notes: [
      'Google Maps finds the courthouses in Jackson, Xenia, Lancaster and Cambridge. It took their addresses for other places.',
      'The app had the courthouse in Jackson 0.4 miles from where it is. You can check in there now.',
    ],
  },
  {
    version: '1.11.1',
    date: '2027-01-01',
    notes: [
      'The button that opens the next stops of a trip in your maps app works. In 1.11.0 a tap on it did nothing.',
    ],
  },
  {
    version: '1.11.0',
    date: '2027-01-01',
    notes: [
      'New on a trip, below Directions: one button opens the next stops in Apple Maps or Google Maps, ten at a time.',
      'Stops you’ve visited drop out, so tap it again for the rest. On a trip from A to B, it leads on to B.',
      'Waze only takes one stop at a time, so the button isn’t there if you picked Waze in Settings.',
    ],
  },
  {
    version: '1.10.0',
    date: '2027-01-01',
    notes: [
      'Visited every stop on a trip from A to B? Tap Look for new courthouses to see other ways there.',
      'You get up to three trips to pick from, with up to 2 hours of extra driving. Tap one to see it on the map.',
      'The form for a custom trip has the same button.',
      'It sends your start, your end and the courthouses not visited yet to the route service, which keeps a log.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-12-31',
    notes: [
      'Nothing should look different, and your visits, trips and backups stay as they are.',
      'Inside, the app now goes by places to visit instead of counties, so it can hold more than courthouses later.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-31',
    notes: [
      'New in Settings: Offer to check in at a courthouse. Turn it on, and the app says when you’re at one you haven’t visited.',
      'One tap then marks the visit with today’s date and opens the card for a note or a photo.',
      'It looks for where you are when you open the app or come back to it. Your location stays on your phone.',
      'On an iPhone, near me finds you again when you open the app, for a day after the last time.',
    ],
  },
  {
    version: '1.7.3',
    date: '2026-12-31',
    notes: [
      'The miles and minutes of a trip from A to B no longer have small detours for turning around at a stop.',
      'Recalculate never picks an order that takes longer than the one your trip has.',
    ],
  },
  {
    version: '1.7.2',
    date: '2026-12-31',
    notes: [
      'A custom trip with eight stops or more gets a better order, which can save a lot of driving.',
      'Recalculate, on a trip from A to B that you saved, puts its stops in the best order and updates the drive.',
      'For one you haven’t saved, tap Change it and then Find courthouses.',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-12-31',
    notes: [
      'A trip credits OpenStreetMap, whose road data it uses, right below the map.',
      'The name of the license for that data is there too.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-31',
    notes: [
      'Trips have screens of their own, and your trips come first, also one you haven’t saved yet.',
      'Find courthouses goes straight to your trip on the map. Save this trip is the only button that saves it.',
      'The stops of a custom trip are in the best order, so the drive is often much shorter.',
      'A custom trip says how much its stops add to driving straight there.',
    ],
  },
  {
    version: '1.6.1',
    date: '2026-12-31',
    notes: [
      'Rename or remove a saved trip right in the list, under Plan a trip.',
      'A custom trip says when it isn’t saved yet, with Save this trip right under its name.',
      'Clear empties a custom trip, and forgets it on this phone.',
      'After you save a custom trip, the next one starts empty.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-31',
    notes: [
      'Backups hold your saved trips too, and Restore brings them back.',
      'If a trip starts or ends at your location, the backup only names the closest town.',
      'The Menu says when a saved trip isn’t in your last backup.',
      'A friend has to update the app before they can open a backup you make with this version.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-31',
    notes: [
      'New under Plan a trip: a custom trip. Pick a start and an end, and see the courthouses along the way.',
      'Make this trip works out the drive through them, one way, with the miles and minutes between stops.',
      'Choose how far off the road is fine, and leave out the courthouses you have already visited.',
      'You can start or end in a bigger city around Ohio too, such as Indianapolis or Pittsburgh.',
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-30',
    notes: ['What’s new opens on top of the Menu, with its own ×, so the Menu stays where it was.'],
  },
  {
    version: '1.4.1',
    date: '2026-12-30',
    notes: ['Show has a new choice, Only mine, for a map without your friends.'],
  },
  {
    version: '1.4.0',
    date: '2026-12-30',
    notes: [
      'Stripes on the map show where you and a friend have both been.',
      'Each friend has a color of their own. Pick it when you merge their file, or tap Edit later.',
      'Gray with a number means several friends have been there. Show picks just one of them.',
      'The key at the top of the map counts how many you share.',
    ],
  },
  {
    version: '1.3.11',
    date: '2026-12-30',
    notes: [
      'After a backup, the app no longer names the file as if it knew. You may have renamed it.',
      'File names have the time in them, so two backups on one day have different names.',
      'Buttons that are off look off, such as Back up before your first visit.',
    ],
  },
  {
    version: '1.3.10',
    date: '2026-12-30',
    notes: [
      'Nothing looks different. The code that reads and writes backups is clearer now.',
      'Every new version is now tested with backups from the earlier ones.',
    ],
  },
  {
    version: '1.3.9',
    date: '2026-12-30',
    notes: [
      'A friend’s long name no longer runs off the screen or into a county’s name.',
      'On the smallest phones, Start at shows Washington Court House in full.',
    ],
  },
  {
    version: '1.3.8',
    date: '2026-12-30',
    notes: [
      'The × stays at the top of the Menu and of a county’s card, and no longer covers a button.',
      'Turned sideways, nothing hides under the iPhone’s camera cutout.',
      'Start at shows a town’s whole name, with Closest to me on its own line on a phone.',
      'A saved trip with a long name has space around it, and other spacing is tidier on small phones and iPads.',
    ],
  },
  {
    version: '1.3.7',
    date: '2026-12-30',
    notes: ['What changed now lists the last five versions, so the app stays quick to download.'],
  },
  {
    version: '1.3.6',
    date: '2026-12-30',
    notes: [
      'Fixed: when a new version is already waiting, the Menu shows only Reload, and no Check button that seems to do nothing.',
    ],
  },
  {
    version: '1.3.5',
    date: '2026-12-30',
    notes: [
      'Fixed: restoring a backup from a phone that lost a photo no longer deletes the good copy on this one. The same goes for friends’ files.',
      'Restore now brings back a photo this phone has lost, if the backup still has it.',
    ],
  },
  {
    version: '1.3.4',
    date: '2026-12-30',
    notes: [
      'Fixed: a visit you restore after your last backup now counts as not backed up yet.',
      'Fixed: Back up and Spreadsheet wait for each other, so a file counts as saved only when it was.',
      'Fixed: “That didn’t save” shows only on the county it is about.',
    ],
  },
  {
    version: '1.3.3',
    date: '2026-12-30',
    notes: [
      'Fixed: a backup now says so if the phone has lost one of your photos, and which county to look in.',
    ],
  },
  {
    version: '1.3.2',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. A visit is now read and written in one place, so adding to it later is safer.',
      'Friends’ lists get the same check as your own visits when the app opens.',
    ],
  },
  {
    version: '1.3.1',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. The code is easier to read, and two tools now check it for mistakes before every release.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-29',
    notes: [
      'New: save a trip under your own name, with the stop you start from. Find it under Your trips, in Plan a trip.',
      'A saved trip shows how many stops you have visited, and how many of those since you saved it.',
      'Near me, or another trip, no longer makes the app forget a trip you saved.',
      "Saved trips stay on this phone. They aren't in backups yet.",
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-29',
    notes: [
      'New: Check for a new version, in the Menu beside the version number.',
      'The app also looks for a new version when you come back to it, at most once an hour.',
      'Fixed: the message about a new version could be missed when the app was slow to start.',
    ],
  },
  {
    version: '1.1.8',
    date: '2026-12-29',
    notes: ['Fixed: on a computer, the map could get stuck while you dragged it with a mouse.'],
  },
  {
    version: '1.1.7',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. What the app remembers for you, such as your maps app, is now in one list, so it is easier to add to.',
    ],
  },
  {
    version: '1.1.6',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. Near me and trips now find your location with the same code, so a fix to one is a fix to both.',
    ],
  },
  {
    version: '1.1.5',
    date: '2026-12-29',
    notes: [
      'Fixed: with a keyboard, Tab could reach the buttons hidden behind an open photo.',
      'Behind the scenes, Restore and Merge share one way to open a file, and both maps app menus share one list.',
    ],
  },
  {
    version: '1.1.4',
    date: '2026-12-29',
    notes: [
      'Fixed: choosing a second backup while the first was still being restored could leave older notes on the phone.',
      'Fixed: opening two files from the same new friend at the same moment could list that friend twice.',
    ],
  },
  {
    version: '1.1.3',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. The app’s biggest file of rules is now six smaller ones, so each is easier to change safely.',
    ],
  },
  {
    version: '1.1.2',
    date: '2026-12-29',
    notes: [
      'Fixed: changing a friend’s name while also loading their newer file could bring back their old list.',
      'Fixed: a friend you removed could come back if you were changing their name at the time.',
      'Fixed: a photo saved while a backup was being made could be missing from it, with no reminder to back up again.',
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. Near me and trips now share the same list and map code, so new kinds of trips are easier to add.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-29',
    notes: [
      'New: Plan a trip, in the Menu. Choose a ready-made loop of all 88 courthouses or of one region.',
      'The list goes into driving order, with the miles and minutes between stops, and the map draws the loop.',
      'The trip shows which stop is next, with directions. Marking a visit moves it on to the one after.',
      'Times are for driving only and don’t include traffic. The route data is from OpenStreetMap.',
    ],
  },
  {
    version: '1.0.2',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. The rules behind visits and backups now have stricter checks, so a mistake is caught before a release.',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-12-29',
    notes: [
      'Removing a visit, a photo or a friend now asks in a box that covers the screen, and says what will be deleted.',
      'The question now mentions a visit’s note as well as its photos.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-29',
    notes: [
      'The redesign is finished: every part of the screen now runs on the new foundation, ready for new features.',
      'The map and header are rebuilt behind the scenes, and should look the same.',
      'If the map ever stops working, the list, your visits and Backup keep going.',
      'In Safari, the page could jump when the map zoomed while you were scrolled down. It now stays still.',
    ],
  },
  {
    version: '0.0.12',
    date: '2026-12-29',
    notes: [
      'Near me is rebuilt behind the scenes, and should look the same.',
      'A town you choose while the app is still looking for your location is now kept.',
    ],
  },
  {
    version: '0.0.11',
    date: '2026-12-29',
    notes: [
      'The county card and photos are rebuilt behind the scenes, and should look the same.',
      'If the phone is full when a note is saved, the note is kept while its card is open and tried again with your next change.',
      'A visit that could not be removed no longer says “Visit removed.”',
    ],
  },
  {
    version: '0.0.10',
    date: '2026-12-29',
    notes: [
      'Nothing should look different. The app now keeps what its screens share in one place, which makes room for new features.',
    ],
  },
  {
    version: '0.0.9',
    date: '2026-12-29',
    notes: ['Tap the version number to see what changed in each version.'],
  },
  {
    version: '0.0.8',
    date: '2026-12-28',
    notes: [
      'Each tab shows how many courthouses it holds.',
      'The numbers follow your search, near me and a goal shared with friends.',
      'Versions are now numbered like this one. The version before it was app-7.',
    ],
  },
  {
    version: 'app-7',
    date: '2026-12-28',
    notes: [
      'A Menu button at the top opens Backup, Friends and Settings, so there is no scrolling past the counties.',
      'If one part of the app stops working, the rest keeps going.',
    ],
  },
  {
    version: 'app-6',
    date: '2026-12-28',
    notes: [
      'A photo you just added shows right away. It could say “Photo not available” before.',
      'A backup made by a newer version is turned down, and nothing is changed.',
    ],
  },
];
