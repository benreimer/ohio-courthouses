# Ohio courthouses

A home-screen web app for tracking visits to Ohio's 88 county courthouses: https://benreimer.github.io/ohio-courthouses/

Open the address on a phone, add it to the home screen, and use it from the icon. It works with no signal once it has been opened.

**Each person's visits, notes, photos and location stay on their own phone.** There is no account and no server, so the backup file is the only second copy.

**Friends swap backup files.** "Merge a friend's file" shows their visits next to yours. The two lists are stored apart, and a backup holds only its owner's visits.

## Folders

- `docs/` is the app, served by GitHub Pages
- `src/` holds the courthouse, county and town lists, and the scripts that check them and write the JSON files in `docs/`
- `tests/unit/` checks the rules, the data and the release files, in about a second
- `tests/integration/` runs the whole app at phone size in a browser, in about a minute

`docs/index.html` is the screen, and `docs/logic.js` holds the rules it follows.

## Tests

```
npm install && npx playwright install chromium
npm test                  # everything
npm run test:unit
npm run test:integration  # BROWSER=webkit for Safari's engine
```

GitHub also runs them after every push (the Actions tab). They don't hold back a release: the app is published from `main` either way, so run them first.

## Releasing

To release a change, set a new version in both `docs/sw.js` (`VERSION`) and `docs/index.html` (`app-version`). Phones pick it up the next time the app is opened with a signal.

Nothing personal belongs in this repository. Tests use made-up visits and public places, and a unit test looks for private details.

## Where the data comes from

- Courthouse names, addresses and years: the Ohio Supreme Court's courthouse page, checked against the Ohio Judicial Conference directory and county websites
- County outlines: the State of Ohio's county boundary layer (maps.ohio.gov), simplified
- Courthouse positions and towns: the U.S. Census Bureau
