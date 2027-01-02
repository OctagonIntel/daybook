// The bigger storage in this browser, for what's inside pictures and drawings. If a browser doesn't allow it, everything still works
// online and simply isn't kept here.
const shelfFor = name => {
  const open = () => new Promise((yes, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kept');
    r.onsuccess = () => yes(r.result); r.onerror = r.onblocked = () => no(r.error);
  });
  let db;
  const use = async (how, fn) => { db ||= open(); const t = (await db).transaction('kept', how), ask = fn(t.objectStore('kept')); return new Promise((yes, no) => { t.oncomplete = () => yes(ask.result); t.onerror = t.onabort = () => no(t.error); }); };
  const kept = new Map(), going = new Map();
  let round = 0; // goes up when everything is cleared, so a slow save from before can't count afterwards
  return {
    has: (id, data) => kept.get(id) === data,
    put(id, data, then) {
      if (going.get(id) === data || (data ? kept.get(id) === data : !kept.has(id))) return;
      const mine = round;
      going.set(id, data);
      use('readwrite', s => (data ? s.put(data, id) : s.delete(id))).then(() => {
        if (mine !== round || going.get(id) !== data) return;
        going.delete(id); if (data) kept.set(id, data); else kept.delete(id);
        then();
      }).catch(() => { /* not allowed or full: it stays where it was. Not tried again until the app is reopened. */ });
    },
    async all() {
      try { const [ids, data] = await Promise.all([use('readonly', s => s.getAllKeys()), use('readonly', s => s.getAll())]); ids.forEach((id, i) => kept.has(id) || going.has(id) || kept.set(id, data[i])); return new Map(ids.map((id, i) => [id, data[i]])); } catch { return new Map(); }
    },
    clear() { round++; kept.clear(); going.clear(); use('readwrite', s => s.clear()).catch(() => {}); },
  };
};
export const shelf = shelfFor('daybook-pictures'), sharedShelf = shelfFor('daybook-shared-pictures'); // your own, and the ones in shared notes
