// Which maps app opens directions, which version of the app this is, whether there is a newer
// one, and what changed in each.
import {useEffect, useRef, type Dispatch, type SetStateAction} from 'react';
import {CHANGES} from './changes.ts';
import {shortDate} from './dates.ts';
import {MapsMenu} from './MapsMenu.tsx';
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
  const line = useRef<HTMLParagraphElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  const reload = useRef<HTMLButtonElement>(null);
  // the list opens below the end of the menu
  useEffect(() => {
    if (news) line.current?.scrollIntoView();
  }, [news]);
  // so does the answer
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
      <p id="version" ref={line}>
        <button
          id="news"
          aria-expanded={news}
          aria-controls="changes"
          onClick={() => onNews(!news)}
        >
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
      <div id="changes" hidden={!news}>
        {news &&
          CHANGES.map(c => (
            <section key={c.version}>
              <h3>
                {c.version} <small>{shortDate(c.date)}</small>
              </h3>
              <ul>
                {c.notes.map(n => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </div>
  );
}
