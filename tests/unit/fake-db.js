// A small stand-in for the phone's database, so the storage file can be tested without a browser.
// Like the real one, a transaction is written whole or not at all, two of them never undo each
// other, and answers arrive later.
export function fakeDb() {
  // dropped: the connection has died. full: an id that doesn't fit. most: how many
  // writes were ever going on at once
  const db = {
    stores: new Map(),
    opened: 0,
    dropped: false,
    full: null,
    refuse: 0,
    deleted: [],
    writing: 0,
    most: 0,
  };
  const later = f => setTimeout(f, 0);
  const copy = x => structuredClone(x);
  const connection = () => {
    let dead = false;
    const self = {
      objectStoreNames: {contains: n => db.stores.has(n)},
      createObjectStore: n => db.stores.set(n, new Map()),
      close() {
        dead = true;
      },
    };
    self.transaction = (names, mode) => {
      if (dead || db.dropped) {
        dead = true;
        db.dropped = false;
        throw new DOMException('the connection is closing', 'InvalidStateError');
      }
      const work = new Map(names.map(n => [n, new Map(db.stores.get(n))]));
      const t = {error: null};
      const changes = [];
      let stopped = false;
      const ask = result => ({result});
      const must = () => {
        if (mode !== 'readwrite') throw new DOMException('read only', 'ReadOnlyError');
      };
      t.objectStore = n => ({
        getAll: () =>
          ask([...work.get(n).values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map(copy)),
        get: id => ask(copy(work.get(n).get(id))),
        put: x => {
          must();
          if (x.id === db.full) {
            stopped = true;
            t.error = new DOMException('full', 'QuotaExceededError');
          }
          work.get(n).set(x.id, copy(x));
          changes.push(all => all.get(n).set(x.id, copy(x)));
        },
        delete: id => {
          must();
          work.get(n).delete(id);
          changes.push(all => all.get(n).delete(id));
        },
      });
      if (mode === 'readwrite') db.most = Math.max(db.most, ++db.writing);
      later(() => {
        if (mode === 'readwrite') db.writing--;
        if (stopped) return t.onabort();
        for (const change of changes) change(db.stores);
        t.oncomplete();
      });
      return t;
    };
    return self;
  };
  db.indexedDB = {
    open() {
      const r = {};
      db.opened++;
      later(() => {
        if (db.refuse) {
          db.refuse--;
          r.error = new DOMException('no', 'UnknownError');
          return r.onerror();
        }
        const fresh = !db.stores.size;
        r.result = connection();
        if (fresh) r.onupgradeneeded();
        r.onsuccess();
      });
      return r;
    },
    deleteDatabase: n => {
      db.deleted.push(n);
    },
  };
  db.rows = n => [...db.stores.get(n).values()];
  return db;
}
