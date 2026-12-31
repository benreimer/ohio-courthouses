// The spreadsheet: one row for each county with something to save. It can't be read back.
import {fullAddress} from './directions.ts';
import type {Logged} from './types.ts';

export function csv(list: Logged[]): string {
  const cell = (x: unknown) => {
    let t = String(x ?? '');
    if (/^[=+\-@]/.test(t)) t = ' ' + t;
    return /[",\r\n]|^ /.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const out: unknown[][] = [
    [
      'County',
      'Courthouse',
      'Address',
      'Date visited',
      'Notes',
      'Photos',
      'Second building',
      'Second building seen',
    ],
  ];
  for (const {c, v, w} of list)
    out.push([
      c.county,
      c.main.name,
      fullAddress(c.main),
      v && v.visitedOn,
      v && v.notes,
      v ? v.photoIds.length : 0,
      c.also?.[0]?.name,
      w && w.visitedOn,
    ]);
  return '\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
