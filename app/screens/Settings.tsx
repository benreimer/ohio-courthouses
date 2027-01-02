// Which maps app opens directions, the offer to check in at a courthouse, which version of the app
// this is, whether there is a newer one, and what changed in each.
import {useEffect, useRef, useState, type Dispatch, type SetStateAction} from 'react';
import {MapsMenu} from '../places/MapsMenu.tsx';
import {WhatsNew} from '../updates/WhatsNew.tsx';
import {notFoundNow, WHAT_IT_DOES} from '../near/checkInView.ts';
import {checkedText, UPDATE_READY, type Checked} from '../updates/updateView.ts';
import type {SettingsActions} from './actions.ts';
import type {UpdateActions} from '../updates/updateActions.ts';
import type {NoSpot} from '../near/location.ts';
import type {MapsApp} from '../shared/types.ts';
export type SettingsProps = {
  mapsApp: MapsApp;
  checkIn: boolean;
  ready: boolean;
  version: string;
  update: boolean;
  actions: SettingsActions & UpdateActions;
};
// held by the menu, which forgets them when it closes
type Held = {
  news: boolean;
  onNews: (open: boolean) => void;
  checked: Checked;
  onChecked: Dispatch<SetStateAction<Checked>>;
};
export function Settings({
  mapsApp,
  checkIn,
  ready,
  version,
  update,
  actions,
  news,
  onNews,
  checked,
  onChecked,
}: SettingsProps & Held) {
  const said = checkedText(checked, update, version);
  const waiting = said === UPDATE_READY; // a new version is here, so there is nothing to check
  // not if the menu was closed in the meantime
  async function check() {
    onChecked('looking');
    const found = await actions.checkForUpdate();
    onChecked(now => (now === 'looking' ? found : now));
  }
  const answer = useRef<HTMLParagraphElement>(null);
  const reload = useRef<HTMLButtonElement>(null);
  // the answer comes below the end of the menu
  useEffect(() => {
    if (checked) answer.current?.scrollIntoView({block: 'nearest'});
  }, [checked]);
  // Check was tapped, and is gone now. The new version can be here before the answer is
  const asked = checked === 'looking' || checked === 'ready';
  useEffect(() => {
    if (waiting && asked) reload.current?.focus({preventScroll: true});
  }, [waiting, asked]);
  return (
    <div id="settings">
      <h2>Settings</h2>
      <label htmlFor="app2">
        Directions open in
        <MapsMenu id="app2" mapsApp={mapsApp} actions={actions} />
      </label>
      <CheckIn {...{checkIn, ready, actions}} />
      <p id="version">
        <button id="news" aria-haspopup="dialog" onClick={() => onNews(true)}>
          Version {version}
        </button>
        {!waiting && (
          <button id="check" onClick={check}>
            Check for a new version
          </button>
        )}
      </p>
      <p id="checked" ref={answer} role="status">
        {said}
        {waiting && (
          <>
            {' '}
            <button id="fresh2" ref={reload} onClick={actions.reload}>
              Reload
            </button>
          </>
        )}
      </p>
      {news && <WhatsNew version={version} onClose={() => onNews(false)} />}
    </div>
  );
}

// The switch. Turning it on is the tap that lets the phone ask for its location
function CheckIn({checkIn, ready, actions}: Pick<SettingsProps, 'checkIn' | 'ready' | 'actions'>) {
  const [says, setSays] = useState<NoSpot | 'looking' | null>(null);
  async function turn(on: boolean) {
    setSays(on ? 'looking' : null);
    const why = await actions.offerCheckIn(on);
    // or else it has been turned off in the meantime
    if (on) setSays(now => (now === 'looking' ? why : now));
  }
  return (
    <div id="offering">
      <label>
        <input
          id="offer"
          type="checkbox"
          checked={checkIn}
          disabled={!ready}
          aria-describedby="offerwhat"
          onChange={e => turn(e.target.checked)}
        />
        Offer to check in when you're there
      </label>
      <p id="offerwhat">{WHAT_IT_DOES}</p>
      <p id="offersaid" role="status">
        {says === 'looking' ? 'Finding you…' : says && notFoundNow(says)}
      </p>
    </div>
  );
}
