// Just enough ZIP to write and read a backup: files are stored, not
// compressed (photos are JPEGs already).
const table = Array.from({length: 256}, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = ~0;
  for (const x of b) c = table[(c ^ x) & 255]! ^ (c >>> 8);
  return ~c >>> 0;
};
type Field = readonly [bytes: 2 | 4, value: number];
const pack = (size: number, fields: readonly Field[]) => {
  const v = new DataView(new ArrayBuffer(size));
  let p = 0;
  for (const [n, x] of fields) {
    if (n === 2) v.setUint16(p, x, true);
    else v.setUint32(p, x, true);
    p += n;
  }
  return new Uint8Array(v.buffer);
};

export function makeZip(
  files: readonly (readonly [name: string, data: Uint8Array<ArrayBuffer>])[],
  when = new Date(),
): Blob {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const out: Uint8Array<ArrayBuffer>[] = [];
  const dir: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name);
    const same: Field[] = [
      [2, 20],
      [2, 0x800],
      [2, 0],
      [2, time],
      [2, date],
      [4, crc(data)],
      [4, data.length],
      [4, data.length],
      [2, n.length],
      [2, 0],
    ];
    out.push(pack(30, [[4, 0x04034b50], ...same]), n, data);
    dir.push(
      pack(46, [[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]),
      n,
    );
    at += 30 + n.length + data.length;
  }
  const size = dir.reduce((t, b) => t + b.length, 0);
  return new Blob(
    [
      ...out,
      ...dir,
      pack(22, [
        [4, 0x06054b50],
        [2, 0],
        [2, 0],
        [2, files.length],
        [2, files.length],
        [4, size],
        [4, at],
        [2, 0],
      ]),
    ],
    {type: 'application/zip'},
  );
}

// returns a Map of name -> Uint8Array, and throws if the file isn't one of ours or is damaged
export function readZip(buffer: ArrayBuffer): Map<string, Uint8Array<ArrayBuffer>> {
  const v = new DataView(buffer);
  const all = new Uint8Array(buffer);
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a ZIP file');
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('damaged ZIP file');
    const size = v.getUint32(p + 24, true);
    const n = v.getUint16(p + 28, true);
    const at = v.getUint32(p + 42, true);
    if (v.getUint16(p + 10, true) !== 0) throw new Error('compressed ZIP file');
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const data = all.slice(from, from + size);
    if (crc(data) !== v.getUint32(p + 16, true)) throw new Error('damaged ZIP file');
    files.set(new TextDecoder().decode(all.subarray(p + 46, p + 46 + n)), data);
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return files;
}
