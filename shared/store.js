/* Storage (shared; don't edit per app). One IndexedDB database per collection, one record per item.
   Databases are never upgraded: an upgrade waits for every other open copy of the app to close, and a copy frozen
   in a background tab can block it for good, leaving the app stuck on its loading screen. To store a new kind of
   data, add a collection. To add a field, just write it, and give it a default where records are read (clean). */
'use strict';
function openDb(name) {
  const dbName = APP.slug + '-' + name;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName); // no version: opens whatever exists
    req.onupgradeneeded = () => req.result.createObjectStore('records');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const idb = req.result, listeners = new Set();
      const channel = 'BroadcastChannel' in self ? new BroadcastChannel(dbName) : null;

      const all = () => new Promise((ok, fail) => {
        const tx = idb.transaction('records'), s = tx.objectStore('records'), ids = s.getAllKeys(), rows = s.getAll();
        tx.oncomplete = () => ok(ids.result.map((id, i) => [id, rows.result[i]]));
        tx.onabort = () => fail(tx.error);
      });
      const emit = async () => { const rows = await all(); listeners.forEach(f => f(rows)); };
      if (channel) channel.onmessage = () => emit().catch(() => {}); // another window changed something

      /* Resolves only once the change is committed. 'relaxed' hands it to Android without waiting for the storage chip, which can take
         seconds on a busy phone. Closing or crashing the app loses nothing; only the phone itself losing power at that moment could. */
      const write = (work, t = performance.now()) => new Promise((ok, fail) => {
        const tx = idb.transaction('records', 'readwrite', { durability: 'relaxed' });
        let missing = false;
        work(tx.objectStore('records'), () => { missing = true; tx.abort(); });
        tx.oncomplete = ok;
        tx.onabort = () => fail(missing ? { code: 'missing' } : tx.error?.name === 'QuotaExceededError' ? { code: 'quota_exceeded' } : tx.error);
      }).then(async () => {
        if (name !== 'backup-folder') { timing.save = performance.now() - t; requestAnimationFrame(() => setTimeout(() => timing.shown = performance.now() - t)); }
        channel?.postMessage(1); await emit();
      });

      resolve({
        all,
        get: id => new Promise((ok, fail) => { const tx = idb.transaction('records'), q = tx.objectStore('records').get(id); tx.oncomplete = () => ok(q.result); tx.onabort = () => fail(tx.error); }),
        put: (id, value) => write(s => s.put(value, id)),
        update: (id, patch) => write((s, abort) => { const q = s.get(id); q.onsuccess = () => q.result ? s.put({ ...q.result, ...patch }, id) : abort(); }),
        remove: id => write(s => s.delete(id)),
        subscribe: f => listeners.add(f),
      });
    };
  });
}
