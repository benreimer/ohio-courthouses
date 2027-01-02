// Photos on the card of a place: the row of small ones with Add photos, and one as big as the
// screen.
import {useEffect, useState, type ChangeEvent, type RefObject} from 'react';
import {unread} from './cardView.ts';
import {askDeletePhoto} from '../ui/askView.ts';
import {usePicture} from './photos.ts';
import {Ask} from '../ui/Ask.tsx';
import {Box} from '../ui/Box.tsx';
import type {CardActions} from '../screens/actions.ts';
import type {PlaceId} from '../shared/ids.ts';
import type {Visit} from '../shared/types.ts';
// a photo that was tapped, and what to go back to
export type Shown = {id: string; label: string; yours: boolean; button: HTMLElement};
export type OnShow = (photo: Shown) => void;

export function Photos({
  id,
  visit,
  adding,
  actions,
  onShow,
}: {
  id: PlaceId;
  visit: Visit;
  adding: number;
  actions: CardActions;
  onShow: OnShow;
}) {
  const [bad, setBad] = useState(0);
  const n = visit.photoIds.length;
  async function chosen(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    setBad(0);
    setBad(await actions.addPhotos(id, files));
  }
  return (
    <>
      <div id="pics" role="group" aria-label="Photos">
        <label id="add" htmlFor="file">
          Add photos
          <input id="file" type="file" accept="image/*" multiple onChange={chosen} />
        </label>
        {visit.photoIds.map((p, i) => (
          <Thumb
            key={p}
            id={p}
            label={`Photo ${i + 1} of ${n}`}
            gone="Photo not available"
            yours
            onShow={onShow}
          />
        ))}
        {adding > 0 && (
          <span>
            <em>Saving…</em>
          </span>
        )}
      </div>
      <p id="oops" role="status" hidden={!bad}>
        {unread(bad)}
      </p>
    </>
  );
}
export function Thumb({
  id,
  label,
  gone,
  yours,
  onShow,
}: {
  id: string;
  label: string;
  gone: string;
  yours: boolean;
  onShow: OnShow;
}) {
  const url = usePicture(id);
  const [broken, setBroken] = useState(false);
  return (
    <button
      data-p={id}
      aria-label={label}
      onClick={e => onShow({id, label, yours, button: e.currentTarget})}
    >
      {url === null || broken ? (
        yours ? (
          <em>{gone}</em>
        ) : (
          gone
        )
      ) : (
        <img alt="" src={url || undefined} onError={() => setBroken(true)} />
      )}
    </button>
  );
}

/* ---------- one photo, as big as the screen ---------- */
export function Viewer({
  photo,
  called,
  card,
  onDelete,
  onClose,
}: {
  photo: Shown;
  called: string;
  card: RefObject<HTMLElement | null>;
  onDelete: (photo: Shown) => void;
  onClose: () => void;
}) {
  const url = usePicture(photo.id);
  const [asking, ask] = useState(false);
  // an iPhone doesn't focus a button that is tapped, so the box can't know where to go back to
  useEffect(
    () => () =>
      (photo.button.isConnected ? photo.button : card.current)?.focus({preventScroll: true}),
    [photo, card],
  );
  return (
    <Box id="big" aria-label="Photo" onClose={onClose}>
      <img id="bigimg" alt={photo.label} src={url || undefined} />
      <div>
        {photo.yours && (
          <button id="bin" onClick={() => ask(true)}>
            Delete photo
          </button>
        )}
        <button id="shut" onClick={onClose}>
          Close
        </button>
      </div>
      {asking && (
        <Ask
          question={askDeletePhoto(called, photo.label)}
          onYes={() => onDelete(photo)}
          onNo={() => ask(false)}
        />
      )}
    </Box>
  );
}
