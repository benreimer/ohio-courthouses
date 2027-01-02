// One real file for every kind of backup there has ever been, so every later version can prove that
// it still reads them all. Everything in them is made up.
//   file          the backup, written by the version in madeBy. *.saved.json next to it is what
//                 that version had saved at the time, so it is what a restore has to give back
//   missing       photos the file names but doesn't hold
//   trips         in *.saved.json: the saved trips that version had. tripsBack has them the way a
//                 restore gives them back, without a start or an end that is someone's own
//   drives        in *.saved.json: the miles of each day, since format 4
//   fingerprint   the SHA-256 of the backup, and saved of the file next to it
// These files never change and are never removed: someone may still have a backup like it. A new
// kind of backup gets a new file. README.md says how.
import fs from 'node:fs';
import {createHash} from 'node:crypto';

export const SAMPLES = [
  {
    file: '1-claude.json',
    madeBy: 'the version inside Claude',
    missing: 3,
    fingerprint: 'bc1b98ab8e75e9dd18fd57bb481ad553626c7a5f606420e0e8e0e5695e4f9a15',
    saved: '0775ecf2fdd02121ada1d27b2e51d965d1201b38b730943a8fdd421fd1e9646c',
  },
  {
    file: '2-normal.zip',
    madeBy: 'app-2',
    missing: 0,
    fingerprint: '188bd71337a7a17132f6112c9f256a6412ad69a427bb3becd88ad950ad6ad8de',
    saved: '7a492b9f679929f13c12e16b3efdff0d327d13d9cdc3625546345d5c3e901d52',
  },
  {
    file: '2-lost-photo.zip',
    madeBy: '1.3.7',
    missing: 2,
    fingerprint: 'a0fff5e0f894362ccd4f98db37aa37b5003ead131e79b06d59d69b03c5683441',
    saved: '50f5e8b87431bf33663b90661f303a2312f89a02512144c403738ccf57d4dbfd',
  },
  {
    file: '3-normal.zip',
    madeBy: '1.6.0',
    missing: 0,
    fingerprint: '2d8cfa879fd15db30036edcbca1a2838443cb34c56c5a5330334af8ab197b4a0',
    saved: '6ed1df84f517d301df3ee5fb52d4e9cf046f679f002a91cb133f5f938bada353',
  },
  {
    file: '3-lost-photo.zip',
    madeBy: '1.6.0',
    missing: 2,
    fingerprint: 'd82911b185fdaa47643c499431870bf991070e138770f40f93af95173f6d4da8',
    saved: 'c40e6b5a9d5f6b472a25d0f8baf3a3f227d7c508ce71a1c8ea29f1f4416ca73b',
  },
  {
    file: '4-normal.zip',
    madeBy: '1.14.0',
    missing: 0,
    fingerprint: '2ff754a605543cf9faca85c82edc9ed05cbc55a585ed1104e70bb760a3e8d671',
    saved: '363f601ce03076811a3622c1376bede90fd67b436d244fdbf0d0250e762b78ba',
  },
  {
    file: '4-lost-photo.zip',
    madeBy: '1.14.0',
    missing: 2,
    fingerprint: 'e61402e12e2c83cbcc0122c1fed31b335a9aff3eb49f0d174d4261f692c6c7e3',
    saved: '77df73f86f91a565dfee120bc39b3e98c2cc1d4d587f5141efc65c4e8872a85b',
  },
];
export const folder = new URL('./', import.meta.url);
export const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex');
export const bytesOf = ({file}) => fs.readFileSync(new URL(file, folder));
export const savedFile = ({file}) => file.replace(/\.\w+$/, '.saved.json');
// What a restore gives back: every visit with the photos the file holds. A kind that doesn't say
// when a visit last changed gives back no moment.
export function wanted(sample) {
  const saved = JSON.parse(bytesOf({file: savedFile(sample)}));
  const {trips: tripsHad = [], tripsBack = [], drives = []} = saved;
  return {
    ...saved,
    tripsHad,
    trips: tripsBack,
    drives,
    visits: saved.visits.map(v => ({
      ...v,
      photoIds: v.photoIds.filter(id => id in saved.photos),
      updatedAt: v.updatedAt ?? '',
    })),
  };
}
// Visits as the version that saved them would have said it. A later one may know more about a
// visit, and that is fine, as long as nothing that was saved is lost or different.
export const asSaved = (visits, {visits: [first]}) =>
  visits.map(v => Object.fromEntries(Object.keys(first).map(k => [k, v[k]])));
