// The spreadsheet: one row for each place with something to save. It can't be read back.
import {fullAddress} from '../places/directions.ts';
import type {Kind, Logged} from '../shared/types.ts';

const KINDS: Record<Kind, string> = {
  courthouse: 'Courthouse',
  presidential: 'Presidential site',
};

export function csv(list: Logged[]): string {
  const cell = (x: unknown) => {
    let t = String(x ?? '');
    if (/^[=+\-@]/.test(t)) t = ' ' + t;
    return /[",\r\n]|^ /.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const out: unknown[][] = [
    [
      'County',
      'Place',
      'Kind',
      'Address',
      'Date visited',
      'Notes',
      'Photos',
      'Second building',
      'Second building seen',
    ],
  ];
  for (const {site, v, w} of list)
    out.push([
      site.county,
      site.main.name,
      KINDS[site.kind],
      fullAddress(site.main),
      v && v.visitedOn,
      v && v.notes,
      v ? v.photoIds.length : 0,
      site.also?.[0]?.name,
      w && w.visitedOn,
    ]);
  return '\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
