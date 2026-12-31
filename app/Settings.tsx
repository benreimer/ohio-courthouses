// Which maps app opens directions, which version of the app this is, whether there is a newer
// one, and what changed in each.
import {useEffect, useRef, type Dispatch, type SetStateAction} from 'react';
import {MapsMenu} from './MapsMenu.tsx';
import {WhatsNew} from './WhatsNew.tsx';
import {checkedText, UPDATE_READY, type Checked} from './updateView.ts';
import type {SettingsActions, UpdateActions} from './actions.ts';
import type {MapsApp} from './types.ts';
export type SettingsProps = {
  mapsApp: MapsApp;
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
